//! Online play: rooms of up to four friends, with bots in the empty seats.
//!
//! - [`protocol`]: the JSON messages over the WebSocket.
//! - [`room`]: the pure room logic (seats, reconnects, the match itself).
//! - [`hub`]: one message in, stored changes and messages out, over a [`hub::Store`].
//!
//! The binary `lagrande-server` is a local WebSocket server for development.
//! In production (phase 2) an AWS Lambda behind API Gateway calls the same
//! [`hub`] logic with a DynamoDB store.

pub mod hub;
pub mod protocol;
pub mod room;
