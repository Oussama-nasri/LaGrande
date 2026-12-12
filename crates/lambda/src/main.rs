//! The production game server: one AWS Lambda behind an API Gateway WebSocket API.
//!
//! API Gateway keeps the players' WebSockets open and calls this function for
//! each event: `$connect`, `$disconnect`, and every message (`$default`). The
//! function runs the same `lagrande_server::hub` code as the local server,
//! with rooms in DynamoDB, then sends replies back through API Gateway's
//! management API (`PostToConnection`).
//!
//! Environment (set by the CDK stack in `infra/`):
//! - `TABLE_NAME`: the DynamoDB table.
//! - `CALLBACK_URL` (optional): the management endpoint for replies. By
//!   default it comes from the first event: `https://{api}.execute-api.{region}.amazonaws.com/{stage}`.
//!   (It cannot come from the stack: the API needs this function first.)
//! - `ALLOWED_ORIGINS`: comma-separated web origins allowed to connect (empty: any).

use std::collections::HashMap;
use std::sync::{Arc, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_apigatewaymanagement::primitives::Blob;
use lagrande_core::nn::PolicyValueNet;
use lagrande_server::hub::{disconnected, handle};
use lagrande_server::protocol::ServerMsg;
use lagrande_server::room::{Bots, ConnId, Out};
use lambda_runtime::{service_fn, Error, LambdaEvent};
use rand::rngs::StdRng;
use rand::SeedableRng;
use serde_json::{json, Value};

use lagrande_lambda::dynamo::Dynamo;

/// The bots' network, built into the binary: no file to package or download.
static MODEL: &[u8] = include_bytes!("../../../client/public/models/bot.lgw");

/// API Gateway accepts up to 128 KB per message; stay well under it.
const BATCH_BYTES: usize = 96 * 1024;

struct App {
    config: aws_config::SdkConfig,
    dynamo: aws_sdk_dynamodb::Client,
    table: String,
    /// The management API client, made on the first event.
    api: OnceLock<aws_sdk_apigatewaymanagement::Client>,
    bots: Bots,
    origins: Vec<String>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}

fn status(code: i64) -> ApiGatewayProxyResponse {
    ApiGatewayProxyResponse {
        status_code: code,
        ..Default::default()
    }
}

/// Each connection's messages in order, a connection's first message deciding its place.
fn by_connection(out: Vec<Out>) -> Vec<(ConnId, Vec<ServerMsg>)> {
    let mut order: Vec<(ConnId, Vec<ServerMsg>)> = Vec::new();
    let mut index: HashMap<ConnId, usize> = HashMap::new();
    for o in out {
        let i = *index.entry(o.to.clone()).or_insert_with(|| {
            order.push((o.to.clone(), Vec::new()));
            order.len() - 1
        });
        order[i].1.push(o.msg);
    }
    order
}

/// Packs messages into as few WebSocket messages as fit: one alone as itself,
/// several as `{"type":"batch","msgs":[...]}`. A move followed by bot turns
/// becomes one message per player instead of a dozen, which is faster and
/// cheaper (API Gateway bills per message).
fn pack(msgs: Vec<ServerMsg>) -> Vec<String> {
    let mut texts = Vec::new();
    let mut batch: Vec<Value> = Vec::new();
    // `{"msgs":[...],"type":"batch"}` around the messages, and a comma between them.
    const WRAPPER: usize = 32;
    let mut size = WRAPPER;
    let flush = |batch: &mut Vec<Value>, texts: &mut Vec<String>| match batch.len() {
        0 => {}
        1 => texts.push(batch.pop().expect("one message").to_string()),
        _ => texts.push(json!({ "type": "batch", "msgs": std::mem::take(batch) }).to_string()),
    };
    for msg in msgs {
        let value = serde_json::to_value(&msg).expect("messages serialize");
        let len = value.to_string().len() + 1;
        if size + len > BATCH_BYTES && !batch.is_empty() {
            flush(&mut batch, &mut texts);
            size = WRAPPER;
        }
        size += len;
        batch.push(value);
    }
    flush(&mut batch, &mut texts);
    texts
}

impl App {
    async fn handle(
        &self,
        event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
    ) -> Result<ApiGatewayProxyResponse, Error> {
        let request = event.payload;
        let ctx = &request.request_context;
        let route = ctx.route_key.as_deref().unwrap_or("$default");
        let conn: ConnId = ctx.connection_id.clone().unwrap_or_default();
        if self.api.get().is_none() {
            let endpoint = std::env::var("CALLBACK_URL").ok().unwrap_or_else(|| {
                let region = std::env::var("AWS_REGION").unwrap_or_default();
                let api = ctx.apiid.as_deref().unwrap_or_default();
                let stage = ctx.stage.as_deref().unwrap_or_default();
                format!("https://{api}.execute-api.{region}.amazonaws.com/{stage}")
            });
            let config = aws_sdk_apigatewaymanagement::config::Builder::from(&self.config)
                .endpoint_url(endpoint)
                .build();
            let _ = self
                .api
                .set(aws_sdk_apigatewaymanagement::Client::from_conf(config));
        }
        let mut store = Dynamo {
            client: self.dynamo.clone(),
            table: self.table.clone(),
        };
        match route {
            "$connect" => {
                // Only the game's own pages may open a connection.
                let origin = request
                    .headers
                    .get("origin")
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("");
                if !self.origins.is_empty() && !self.origins.iter().any(|o| o == origin) {
                    tracing::warn!(origin, "connection refused: origin not allowed");
                    return Ok(status(403));
                }
            }
            "$disconnect" => {
                let out = disconnected(&mut store, &conn, now_ms()).await;
                self.deliver(&mut store, out).await;
            }
            _ => {
                let body = request.body.as_deref().unwrap_or("");
                let mut rng = StdRng::from_entropy();
                let out = handle(&mut store, &self.bots, &conn, body, now_ms(), &mut rng).await;
                self.deliver(&mut store, out).await;
            }
        }
        Ok(status(200))
    }

    /// Sends every connection its messages, connections in parallel and each
    /// connection's in order. A connection that turns out to be gone is
    /// treated as a disconnect, and the others are told.
    async fn deliver(&self, store: &mut Dynamo, out: Vec<Out>) {
        let mut gone = self.send_all(out).await;
        // Telling the others can find more gone connections; one round is enough.
        for conn in std::mem::take(&mut gone) {
            let out = disconnected(store, &conn, now_ms()).await;
            gone.extend(self.send_all(out).await);
        }
    }

    /// Returns the connections API Gateway no longer knows.
    async fn send_all(&self, out: Vec<Out>) -> Vec<ConnId> {
        let mut tasks = tokio::task::JoinSet::new();
        for (conn, msgs) in by_connection(out) {
            let api = self.api.get().expect("made on the first event").clone();
            tasks.spawn(async move {
                for text in pack(msgs) {
                    let sent = api
                        .post_to_connection()
                        .connection_id(&conn)
                        .data(Blob::new(text))
                        .send()
                        .await;
                    if let Err(e) = sent {
                        let e = e.into_service_error();
                        if e.is_gone_exception() {
                            return Some(conn);
                        }
                        tracing::error!(conn, error = %e, "could not send");
                        return None;
                    }
                }
                None
            });
        }
        let mut gone = Vec::new();
        while let Some(result) = tasks.join_next().await {
            if let Ok(Some(conn)) = result {
                gone.push(conn);
            }
        }
        gone
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Error> {
    lambda_runtime::tracing::init_default_subscriber();
    let config = aws_config::load_from_env().await;
    let table = std::env::var("TABLE_NAME").map_err(|_| "TABLE_NAME is not set")?;
    let origins = std::env::var("ALLOWED_ORIGINS")
        .unwrap_or_default()
        .split(',')
        .map(|o| o.trim().trim_end_matches('/').to_string())
        .filter(|o| !o.is_empty())
        .collect();
    let net = PolicyValueNet::from_bytes(MODEL).map_err(|e| format!("bad model: {e}"))?;
    // Built once per cold start, then reused by every event this instance handles.
    let app = Arc::new(App {
        dynamo: aws_sdk_dynamodb::Client::new(&config),
        config,
        table,
        api: OnceLock::new(),
        bots: Bots::new(Some(Arc::new(net))),
        origins,
    });
    lambda_runtime::run(service_fn(move |event| {
        let app = app.clone();
        async move { app.handle(event).await }
    }))
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_are_grouped_per_connection_in_order() {
        let out = vec![
            Out {
                to: "a".into(),
                msg: ServerMsg::Pong,
            },
            Out {
                to: "b".into(),
                msg: ServerMsg::Left,
            },
            Out {
                to: "a".into(),
                msg: ServerMsg::Left,
            },
        ];
        let grouped = by_connection(out);
        assert_eq!(
            grouped[0],
            ("a".to_string(), vec![ServerMsg::Pong, ServerMsg::Left])
        );
        assert_eq!(grouped[1], ("b".to_string(), vec![ServerMsg::Left]));
    }

    #[test]
    fn one_message_goes_alone_and_many_go_as_a_batch() {
        assert_eq!(
            pack(vec![ServerMsg::Pong]),
            vec![r#"{"type":"pong"}"#.to_string()]
        );
        let texts = pack(vec![ServerMsg::Pong, ServerMsg::Left]);
        assert_eq!(texts.len(), 1);
        let batch: Value = serde_json::from_str(&texts[0]).unwrap();
        assert_eq!(
            batch,
            json!({ "type": "batch", "msgs": [{ "type": "pong" }, { "type": "left" }] })
        );
        // Too much for one message: split.
        let big: Vec<ServerMsg> = (0..2000)
            .map(|_| ServerMsg::error(lagrande_server::protocol::ErrorCode::Busy, "x".repeat(100)))
            .collect();
        let texts = pack(big);
        assert!(texts.len() > 1);
        assert!(texts.iter().all(|t| t.len() <= BATCH_BYTES));
    }
}
