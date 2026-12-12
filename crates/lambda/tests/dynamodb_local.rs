//! The room logic against a real DynamoDB: AWS's emulator, DynamoDB Local.
//! Skipped unless `DYNAMODB_ENDPOINT` is set:
//!
//!     docker run -d -p 8000:8000 amazon/dynamodb-local
//!     DYNAMODB_ENDPOINT=http://localhost:8000 cargo test
//!
//! It checks what the in-memory store cannot: the item format, the condition
//! expressions behind optimistic locking, and the TTL handling.

use aws_sdk_dynamodb::config::{BehaviorVersion, Credentials, Region};
use aws_sdk_dynamodb::types::{
    AttributeDefinition, BillingMode, KeySchemaElement, KeyType, ScalarAttributeType,
};
use aws_sdk_dynamodb::{Client, Config};
use lagrande_lambda::dynamo::Dynamo;
use lagrande_server::hub::{disconnected, handle, Store, StoreError};
use lagrande_server::protocol::ServerMsg;
use lagrande_server::room::Bots;
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};

async fn local_store() -> Option<Dynamo> {
    let endpoint = std::env::var("DYNAMODB_ENDPOINT").ok()?;
    let config = Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .region(Region::new("us-east-1"))
        .credentials_provider(Credentials::new("local", "local", None, None, "test"))
        .endpoint_url(endpoint)
        .build();
    let client = Client::from_conf(config);
    // A fresh table per run, shaped like the CDK one.
    let table = format!("rooms-test-{}", rand::thread_rng().gen::<u32>());
    client
        .create_table()
        .table_name(&table)
        .attribute_definitions(
            AttributeDefinition::builder()
                .attribute_name("pk")
                .attribute_type(ScalarAttributeType::S)
                .build()
                .unwrap(),
        )
        .key_schema(
            KeySchemaElement::builder()
                .attribute_name("pk")
                .key_type(KeyType::Hash)
                .build()
                .unwrap(),
        )
        .billing_mode(BillingMode::PayPerRequest)
        .send()
        .await
        .expect("create the test table");
    Some(Dynamo { client, table })
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64
}

#[tokio::test]
async fn rooms_live_in_dynamodb() {
    let Some(mut store) = local_store().await else {
        eprintln!("skipped: set DYNAMODB_ENDPOINT to run against DynamoDB Local");
        return;
    };
    let bots = Bots::new(None);
    let mut rng = StdRng::seed_from_u64(7);
    let (a, b) = ("conn-a".to_string(), "conn-b".to_string());

    let out = handle(
        &mut store,
        &bots,
        &a,
        r#"{"type":"create","name":"Amira"}"#,
        now_ms(),
        &mut rng,
    )
    .await;
    let ServerMsg::Joined { room, .. } = &out[0].msg else {
        panic!("{out:?}")
    };
    let code = room.clone();

    let out = handle(
        &mut store,
        &bots,
        &b,
        &format!(r#"{{"type":"join","room":"{code}","name":"Bruno"}}"#),
        now_ms(),
        &mut rng,
    )
    .await;
    assert!(
        matches!(out[0].msg, ServerMsg::Joined { seat: 1, .. }),
        "{out:?}"
    );
    assert_eq!(store.binding(&b).await.unwrap(), Some((code.clone(), 1)));

    let out = handle(
        &mut store,
        &bots,
        &a,
        r#"{"type":"start"}"#,
        now_ms(),
        &mut rng,
    )
    .await;
    assert!(
        out.iter()
            .any(|o| matches!(o.msg, ServerMsg::Started { .. })),
        "{out:?}"
    );

    // The stored room round-trips, and a stale version is refused.
    let (stored, version) = store
        .load(&code)
        .await
        .unwrap()
        .expect("the room is stored");
    assert!(stored.game.is_some());
    assert!(
        version >= 3,
        "create, join and start each wrote a version ({version})"
    );
    assert!(matches!(
        store.save(&stored, Some(version - 1)).await,
        Err(StoreError::Conflict)
    ));
    assert!(
        matches!(store.save(&stored, None).await, Err(StoreError::Conflict)),
        "the code is taken"
    );
    assert_eq!(
        store.save(&stored, Some(version)).await.unwrap(),
        version + 1
    );

    // A dropped connection: the binding goes, the seat waits.
    let out = disconnected(&mut store, &b, now_ms()).await;
    assert!(out.iter().all(|o| o.to == a));
    assert_eq!(store.binding(&b).await.unwrap(), None);

    // An expired room counts as gone even before DynamoDB deletes it.
    let (mut room, version) = store.load(&code).await.unwrap().unwrap();
    room.expires = 1;
    store.save(&room, Some(version)).await.unwrap();
    assert!(store.load(&code).await.unwrap().is_none());
}
