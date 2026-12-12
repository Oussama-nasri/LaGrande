//! Rooms and connection bindings in one DynamoDB table.
//!
//! Single-table design, partition key `pk` (string), no sort key:
//!
//! | `pk`            | other attributes                                  |
//! |-----------------|---------------------------------------------------|
//! | `ROOM#K7QX2`    | `room` (the room as JSON), `version`, `ttl`       |
//! | `CONN#<connId>` | `room` (its code), `seat`, `ttl`                  |
//!
//! `ttl` is in seconds since 1970: DynamoDB deletes expired items by itself,
//! for free, so abandoned rooms and dead connections clean themselves up.
//! A room is saved only if its `version` is still the one that was read
//! (a condition expression), which is the optimistic locking `hub` relies on.

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use aws_sdk_dynamodb::types::AttributeValue;
use aws_sdk_dynamodb::Client;
use lagrande_core::Seat;
use lagrande_server::hub::{Store, StoreError, StoreResult, Versioned};
use lagrande_server::room::Room;

/// A connection binding outlives API Gateway's two-hour connection limit.
const CONN_TTL_SECS: u64 = 3 * 60 * 60;

pub struct Dynamo {
    pub client: Client,
    pub table: String,
}

fn room_key(code: &str) -> AttributeValue {
    AttributeValue::S(format!("ROOM#{code}"))
}

fn conn_key(conn: &str) -> AttributeValue {
    AttributeValue::S(format!("CONN#{conn}"))
}

fn unavailable(e: impl std::fmt::Display) -> StoreError {
    StoreError::Unavailable(e.to_string())
}

fn number(item: &HashMap<String, AttributeValue>, name: &str) -> StoreResult<u64> {
    item.get(name)
        .and_then(|v| v.as_n().ok())
        .and_then(|n| n.parse().ok())
        .ok_or_else(|| unavailable(format!("stored item has no number {name}")))
}

fn string<'a>(item: &'a HashMap<String, AttributeValue>, name: &str) -> StoreResult<&'a str> {
    item.get(name)
        .and_then(|v| v.as_s().ok())
        .map(String::as_str)
        .ok_or_else(|| unavailable(format!("stored item has no string {name}")))
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

impl Store for Dynamo {
    async fn load(&mut self, code: &str) -> StoreResult<Option<Versioned>> {
        let out = self
            .client
            .get_item()
            .table_name(&self.table)
            .key("pk", room_key(code))
            // Read the latest write: the version check depends on it.
            .consistent_read(true)
            .send()
            .await
            .map_err(|e| unavailable(e.into_service_error()))?;
        let Some(item) = out.item else {
            return Ok(None);
        };
        // An expired room may linger until DynamoDB deletes it: treat it as gone.
        if number(&item, "ttl")? <= now_secs() {
            return Ok(None);
        }
        let room: Room = serde_json::from_str(string(&item, "room")?).map_err(unavailable)?;
        Ok(Some((room, number(&item, "version")?)))
    }

    async fn save(&mut self, room: &Room, expected: Option<u64>) -> StoreResult<u64> {
        let version = expected.map_or(1, |v| v + 1);
        let json = serde_json::to_string(room).map_err(unavailable)?;
        let mut put = self
            .client
            .put_item()
            .table_name(&self.table)
            .item("pk", room_key(&room.code))
            .item("room", AttributeValue::S(json))
            .item("version", AttributeValue::N(version.to_string()))
            .item("ttl", AttributeValue::N(room.expires.to_string()));
        put = match expected {
            // A new room: its code must be free.
            None => put.condition_expression("attribute_not_exists(pk)"),
            Some(v) => put
                .condition_expression("version = :v")
                .expression_attribute_values(":v", AttributeValue::N(v.to_string())),
        };
        match put.send().await {
            Ok(_) => Ok(version),
            Err(e) => {
                let e = e.into_service_error();
                if e.is_conditional_check_failed_exception() {
                    Err(StoreError::Conflict)
                } else {
                    Err(unavailable(e))
                }
            }
        }
    }

    async fn delete(&mut self, code: &str) -> StoreResult<()> {
        self.client
            .delete_item()
            .table_name(&self.table)
            .key("pk", room_key(code))
            .send()
            .await
            .map_err(|e| unavailable(e.into_service_error()))?;
        Ok(())
    }

    async fn binding(&mut self, conn: &str) -> StoreResult<Option<(String, Seat)>> {
        let out = self
            .client
            .get_item()
            .table_name(&self.table)
            .key("pk", conn_key(conn))
            .consistent_read(true)
            .send()
            .await
            .map_err(|e| unavailable(e.into_service_error()))?;
        let Some(item) = out.item else {
            return Ok(None);
        };
        Ok(Some((
            string(&item, "room")?.to_string(),
            number(&item, "seat")? as Seat,
        )))
    }

    async fn bind(&mut self, conn: &str, code: &str, seat: Seat) -> StoreResult<()> {
        self.client
            .put_item()
            .table_name(&self.table)
            .item("pk", conn_key(conn))
            .item("room", AttributeValue::S(code.to_string()))
            .item("seat", AttributeValue::N(seat.to_string()))
            .item(
                "ttl",
                AttributeValue::N((now_secs() + CONN_TTL_SECS).to_string()),
            )
            .send()
            .await
            .map_err(|e| unavailable(e.into_service_error()))?;
        Ok(())
    }

    async fn unbind(&mut self, conn: &str) -> StoreResult<()> {
        self.client
            .delete_item()
            .table_name(&self.table)
            .key("pk", conn_key(conn))
            .send()
            .await
            .map_err(|e| unavailable(e.into_service_error()))?;
        Ok(())
    }
}
