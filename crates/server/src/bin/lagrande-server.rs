//! The local development server: WebSockets on a port, rooms in memory.
//!
//!     cargo run -p lagrande-server --release
//!
//! Environment:
//! - `LAGRANDE_ADDR`: where to listen (default `127.0.0.1:8787`; use
//!   `0.0.0.0:8787` to play from a phone on the same Wi-Fi).
//! - `LAGRANDE_MODEL`: the bots' network (default `client/public/models/bot.lgw`;
//!   without one the bots play by heuristics).
//!
//! One thread per connection, which is plenty for a few local players. In
//! production, API Gateway holds the connections and Lambda runs the same
//! `hub` code, so none of this file goes to AWS.

use std::collections::HashMap;
use std::io::ErrorKind;
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use lagrande_core::nn::load_shared;
use lagrande_server::hub::{disconnected, handle, MemoryStore};
use lagrande_server::room::{Bots, ConnId, Out};
use rand::rngs::StdRng;
use rand::SeedableRng;
use tungstenite::{Error as WsError, Message};

struct Shared {
    store: MemoryStore,
    rng: StdRng,
    senders: HashMap<ConnId, Sender<String>>,
}

impl Shared {
    fn deliver(&self, out: Vec<Out>) {
        for o in out {
            if let Some(tx) = self.senders.get(&o.to) {
                let text = serde_json::to_string(&o.msg).expect("messages serialize");
                let _ = tx.send(text);
            }
        }
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn main() {
    let addr = std::env::var("LAGRANDE_ADDR").unwrap_or_else(|_| "127.0.0.1:8787".into());
    // From the repository root (cargo run) or from client/ (npm run server).
    let model = std::env::var("LAGRANDE_MODEL").unwrap_or_else(|_| {
        ["client/public/models/bot.lgw", "public/models/bot.lgw"]
            .into_iter()
            .find(|p| std::path::Path::new(p).exists())
            .unwrap_or("client/public/models/bot.lgw")
            .into()
    });
    let bots = match load_shared(&model) {
        Ok(net) => {
            println!("bots: network from {model}");
            Bots::new(Some(net))
        }
        Err(e) => {
            println!("bots: heuristic ({model}: {e})");
            Bots::new(None)
        }
    };
    let bots = Arc::new(bots);
    let shared = Arc::new(Mutex::new(Shared {
        store: MemoryStore::default(),
        rng: StdRng::from_entropy(),
        senders: HashMap::new(),
    }));

    // Old rooms go, as DynamoDB's TTL would delete them.
    {
        let shared = shared.clone();
        thread::spawn(move || loop {
            thread::sleep(Duration::from_secs(60));
            shared.lock().unwrap().store.expire(now_ms());
        });
    }

    let listener =
        TcpListener::bind(&addr).unwrap_or_else(|e| panic!("cannot listen on {addr}: {e}"));
    println!("La Grande server on ws://{addr}");
    let ids = AtomicU64::new(1);
    for stream in listener.incoming() {
        let Ok(stream) = stream else { continue };
        let conn = format!("c{}", ids.fetch_add(1, Ordering::Relaxed));
        let (shared, bots) = (shared.clone(), bots.clone());
        thread::spawn(move || {
            if let Err(e) = serve(stream, conn.clone(), &shared, &bots) {
                println!("{conn}: {e}");
            }
        });
    }
}

fn serve(
    stream: TcpStream,
    conn: ConnId,
    shared: &Mutex<Shared>,
    bots: &Bots,
) -> Result<(), String> {
    stream.set_nodelay(true).ok();
    let mut ws = tungstenite::accept(stream).map_err(|e| format!("handshake failed: {e}"))?;
    // Short reads, so outgoing messages from other players go out promptly.
    ws.get_ref()
        .set_read_timeout(Some(Duration::from_millis(40)))
        .map_err(|e| e.to_string())?;
    let (tx, rx): (Sender<String>, Receiver<String>) = channel();
    shared.lock().unwrap().senders.insert(conn.clone(), tx);
    println!("{conn}: connected");

    let result = (|| loop {
        match ws.read() {
            Ok(Message::Text(text)) => {
                let mut s = shared.lock().unwrap();
                let Shared { store, rng, .. } = &mut *s;
                let out = pollster::block_on(handle(store, bots, &conn, &text, now_ms(), rng));
                s.deliver(out);
            }
            Ok(Message::Close(_)) => return Ok(()),
            Ok(_) => {}
            Err(WsError::Io(e))
                if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {}
            Err(WsError::ConnectionClosed | WsError::AlreadyClosed) => return Ok(()),
            Err(e) => return Err(e.to_string()),
        }
        while let Ok(text) = rx.try_recv() {
            ws.send(Message::Text(text)).map_err(|e| e.to_string())?;
        }
    })();

    let mut s = shared.lock().unwrap();
    s.senders.remove(&conn);
    let out = pollster::block_on(disconnected(&mut s.store, &conn, now_ms()));
    s.deliver(out);
    println!("{conn}: gone");
    result
}
