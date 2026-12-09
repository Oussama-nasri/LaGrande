//! A small policy/value network and the bot that plays with it.
//!
//! Networks are trained in PyTorch (`training/`) and exported to the `.lgw`
//! format below. Inference is plain Rust with no dependencies, so the same
//! model runs on the server, in the simulator and, later, in the browser
//! through WASM.
//!
//! ## `.lgw` format (all little-endian)
//!
//! ```text
//! magic        b"LGW1"
//! u32          format version (2)
//! u32          observation size  (must equal encode::OBS_SIZE)
//! u32          action size       (must equal encode::ACTION_SIZE)
//! u32          encoding version  (must equal encode::ENCODING_VERSION)
//! u32          number of hidden (trunk) layers, T
//! T × layer    trunk, each followed by ReLU
//! layer        policy head  -> logits over ACTION_SIZE actions
//! layer        value head   -> 1 output, used as is (no activation)
//!
//! layer:  u32 in, u32 out, f32[out * in] weights (row-major, PyTorch's
//!         nn.Linear.weight layout), f32[out] bias
//! ```
//!
//! The value is the predicted **points this player will score in the current
//! deal** (the master's doubling included), divided by `encode::POINT_SCALE`
//! (320). Lower is better: -0.625 is winning Jack's Ladder as master, 2.0 is
//! collecting every point of La Grande as master.
//!
//! Version history: v1 had a sigmoid value head predicting a share of points;
//! v2 (Jack's Ladder, master doubling) predicts scaled points directly.

use std::collections::HashMap;
use std::fmt;
use std::path::Path;
use std::sync::{Arc, Mutex, OnceLock};

use rand::{Rng, SeedableRng};
use rand_chacha::ChaCha8Rng;

use crate::bot::Bot;
use crate::encode::{
    action_from_index, encode, legal_mask, ACTION_SIZE, ENCODING_VERSION, OBS_SIZE,
};
use crate::game::Action;
use crate::view::PlayerView;

const MAGIC: &[u8; 4] = b"LGW1";
const FORMAT_VERSION: u32 = 2;

#[derive(Debug)]
pub enum ModelError {
    Io(std::io::Error),
    Format(String),
}

impl fmt::Display for ModelError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ModelError::Io(e) => write!(f, "cannot read model: {e}"),
            ModelError::Format(msg) => write!(f, "invalid model file: {msg}"),
        }
    }
}

impl std::error::Error for ModelError {}

impl From<std::io::Error> for ModelError {
    fn from(e: std::io::Error) -> Self {
        ModelError::Io(e)
    }
}

/// `a · b` with eight running sums, so the compiler can use SIMD (a single
/// running sum must add in order, which it cannot vectorize).
#[inline]
fn dot(a: &[f32], b: &[f32]) -> f32 {
    let mut acc = [0f32; 8];
    let (a8, a_rest) = a.as_chunks::<8>();
    let (b8, b_rest) = b.as_chunks::<8>();
    for (x, y) in a8.iter().zip(b8) {
        for i in 0..8 {
            acc[i] += x[i] * y[i];
        }
    }
    let tail: f32 = a_rest.iter().zip(b_rest).map(|(x, y)| x * y).sum();
    acc.iter().sum::<f32>() + tail
}

/// A fully connected layer: `y = W x + b`.
#[derive(Clone, Debug, PartialEq)]
pub struct Linear {
    pub in_dim: usize,
    pub out_dim: usize,
    /// `out_dim` rows of `in_dim` weights.
    pub weights: Vec<f32>,
    pub bias: Vec<f32>,
}

impl Linear {
    fn forward(&self, x: &[f32]) -> Vec<f32> {
        debug_assert_eq!(x.len(), self.in_dim);
        self.weights
            .chunks_exact(self.in_dim)
            .zip(&self.bias)
            .map(|(row, b)| dot(row, x) + b)
            .collect()
    }

    /// `forward` for several inputs at once: each weight row is read once for
    /// all of them, which is most of the cost of a small network.
    fn forward_batch(&self, xs: &[Vec<f32>]) -> Vec<Vec<f32>> {
        let mut out = vec![Vec::with_capacity(self.out_dim); xs.len()];
        for (row, b) in self.weights.chunks_exact(self.in_dim).zip(&self.bias) {
            for (x, y) in xs.iter().zip(out.iter_mut()) {
                y.push(dot(row, x) + b);
            }
        }
        out
    }

    fn random(in_dim: usize, out_dim: usize, rng: &mut ChaCha8Rng) -> Linear {
        let scale = (1.0 / in_dim as f32).sqrt();
        Linear {
            in_dim,
            out_dim,
            weights: (0..in_dim * out_dim)
                .map(|_| rng.gen_range(-scale..scale))
                .collect(),
            bias: (0..out_dim).map(|_| rng.gen_range(-scale..scale)).collect(),
        }
    }
}

/// An MLP with a shared trunk and two heads.
#[derive(Clone, Debug, PartialEq)]
pub struct PolicyValueNet {
    pub trunk: Vec<Linear>,
    pub policy: Linear,
    pub value: Linear,
}

impl PolicyValueNet {
    /// A randomly initialised network, for tests and as a sanity baseline.
    pub fn random(hidden: &[usize], seed: u64) -> PolicyValueNet {
        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        let mut trunk = Vec::new();
        let mut dim = OBS_SIZE;
        for &h in hidden {
            trunk.push(Linear::random(dim, h, &mut rng));
            dim = h;
        }
        PolicyValueNet {
            trunk,
            policy: Linear::random(dim, ACTION_SIZE, &mut rng),
            value: Linear::random(dim, 1, &mut rng),
        }
    }

    /// Returns the policy logits (one per action) and the value (scaled points).
    pub fn forward(&self, obs: &[f32]) -> (Vec<f32>, f32) {
        assert_eq!(obs.len(), OBS_SIZE, "observation size");
        let mut x = obs.to_vec();
        for layer in &self.trunk {
            x = layer.forward(&x);
            x.iter_mut().for_each(|v| *v = v.max(0.0));
        }
        let logits = self.policy.forward(&x);
        let value = self.value.forward(&x)[0];
        (logits, value)
    }

    /// [`forward`](Self::forward) for several observations in one pass.
    pub fn forward_batch(&self, obs: &[Vec<f32>]) -> Vec<(Vec<f32>, f32)> {
        assert!(obs.iter().all(|o| o.len() == OBS_SIZE), "observation size");
        let mut xs = obs.to_vec();
        for layer in &self.trunk {
            xs = layer.forward_batch(&xs);
            xs.iter_mut()
                .for_each(|x| x.iter_mut().for_each(|v| *v = v.max(0.0)));
        }
        let logits = self.policy.forward_batch(&xs);
        let values = self.value.forward_batch(&xs);
        logits
            .into_iter()
            .zip(values)
            .map(|(l, v)| (l, v[0]))
            .collect()
    }

    pub fn load(path: impl AsRef<Path>) -> Result<PolicyValueNet, ModelError> {
        PolicyValueNet::from_bytes(&std::fs::read(path)?)
    }

    pub fn save(&self, path: impl AsRef<Path>) -> Result<(), ModelError> {
        std::fs::write(path, self.to_bytes())?;
        Ok(())
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        let mut out = Vec::new();
        out.extend_from_slice(MAGIC);
        for v in [
            FORMAT_VERSION,
            OBS_SIZE as u32,
            ACTION_SIZE as u32,
            ENCODING_VERSION,
            self.trunk.len() as u32,
        ] {
            out.extend_from_slice(&v.to_le_bytes());
        }
        for layer in self.trunk.iter().chain([&self.policy, &self.value]) {
            out.extend_from_slice(&(layer.in_dim as u32).to_le_bytes());
            out.extend_from_slice(&(layer.out_dim as u32).to_le_bytes());
            for v in layer.weights.iter().chain(&layer.bias) {
                out.extend_from_slice(&v.to_le_bytes());
            }
        }
        out
    }

    pub fn from_bytes(bytes: &[u8]) -> Result<PolicyValueNet, ModelError> {
        let mut r = Reader { bytes, pos: 0 };
        if r.take(4)? != MAGIC {
            return Err(ModelError::Format("not an .lgw file".into()));
        }
        let version = r.u32()?;
        if version != FORMAT_VERSION {
            return Err(ModelError::Format(format!(
                "format version {version}, expected {FORMAT_VERSION}"
            )));
        }
        let (obs, actions, encoding) = (r.u32()? as usize, r.u32()? as usize, r.u32()?);
        if obs != OBS_SIZE || actions != ACTION_SIZE || encoding != ENCODING_VERSION {
            return Err(ModelError::Format(format!(
                "trained for obs {obs} / actions {actions} / encoding v{encoding}, \
                 this engine uses {OBS_SIZE} / {ACTION_SIZE} / v{ENCODING_VERSION}"
            )));
        }
        let trunk_len = r.u32()? as usize;
        if trunk_len > 64 {
            return Err(ModelError::Format(format!("{trunk_len} hidden layers")));
        }
        let mut trunk = Vec::with_capacity(trunk_len);
        let mut dim = OBS_SIZE;
        for i in 0..trunk_len {
            let layer = r.linear()?;
            if layer.in_dim != dim {
                return Err(ModelError::Format(format!(
                    "layer {i} expects {} inputs, gets {dim}",
                    layer.in_dim
                )));
            }
            dim = layer.out_dim;
            trunk.push(layer);
        }
        let policy = r.linear()?;
        let value = r.linear()?;
        if policy.in_dim != dim
            || policy.out_dim != ACTION_SIZE
            || value.in_dim != dim
            || value.out_dim != 1
        {
            return Err(ModelError::Format(
                "head shapes do not match the trunk".into(),
            ));
        }
        if r.pos != bytes.len() {
            return Err(ModelError::Format(format!(
                "{} trailing bytes",
                bytes.len() - r.pos
            )));
        }
        Ok(PolicyValueNet {
            trunk,
            policy,
            value,
        })
    }
}

struct Reader<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl Reader<'_> {
    fn take(&mut self, n: usize) -> Result<&[u8], ModelError> {
        let end = self.pos.checked_add(n).filter(|&e| e <= self.bytes.len());
        let end = end.ok_or_else(|| ModelError::Format("file is truncated".into()))?;
        let slice = &self.bytes[self.pos..end];
        self.pos = end;
        Ok(slice)
    }

    fn u32(&mut self) -> Result<u32, ModelError> {
        Ok(u32::from_le_bytes(
            self.take(4)?.try_into().expect("4 bytes"),
        ))
    }

    fn f32s(&mut self, n: usize) -> Result<Vec<f32>, ModelError> {
        let bytes = self.take(
            n.checked_mul(4)
                .ok_or_else(|| ModelError::Format("layer too large".into()))?,
        )?;
        Ok(bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|b| f32::from_le_bytes(*b))
            .collect())
    }

    fn linear(&mut self) -> Result<Linear, ModelError> {
        let in_dim = self.u32()? as usize;
        let out_dim = self.u32()? as usize;
        if in_dim == 0 || out_dim == 0 || in_dim > 1 << 16 || out_dim > 1 << 16 {
            return Err(ModelError::Format(format!(
                "bad layer shape {in_dim}x{out_dim}"
            )));
        }
        let weights = self.f32s(in_dim * out_dim)?;
        let bias = self.f32s(out_dim)?;
        Ok(Linear {
            in_dim,
            out_dim,
            weights,
            bias,
        })
    }
}

/// Loads a model once per path and shares it between bots.
pub fn load_shared(path: &str) -> Result<Arc<PolicyValueNet>, ModelError> {
    static CACHE: OnceLock<Mutex<HashMap<String, Arc<PolicyValueNet>>>> = OnceLock::new();
    let cache = CACHE.get_or_init(Default::default);
    if let Some(net) = cache.lock().expect("model cache").get(path) {
        return Ok(net.clone());
    }
    let net = Arc::new(PolicyValueNet::load(path)?);
    cache
        .lock()
        .expect("model cache")
        .insert(path.to_string(), net.clone());
    Ok(net)
}

/// Plays the network's policy directly: one forward pass per decision.
pub struct NeuralBot {
    net: Arc<PolicyValueNet>,
    /// 0 plays the most likely legal action; above 0 samples from the policy.
    temperature: f32,
    rng: ChaCha8Rng,
    name: String,
}

impl NeuralBot {
    pub fn new(net: Arc<PolicyValueNet>, name: impl Into<String>, seed: u64) -> NeuralBot {
        NeuralBot {
            net,
            temperature: 0.0,
            rng: ChaCha8Rng::seed_from_u64(seed),
            name: name.into(),
        }
    }

    pub fn with_temperature(mut self, temperature: f32) -> NeuralBot {
        self.temperature = temperature.max(0.0);
        self
    }

    /// Probabilities over all actions (illegal ones are 0) and the value.
    pub fn evaluate(&self, view: &PlayerView) -> (Vec<f32>, f32) {
        let (logits, value) = self.net.forward(&encode(view));
        (masked_softmax(&logits, &legal_mask(view)), value)
    }
}

/// Softmax over the legal entries; illegal entries get probability 0.
pub fn masked_softmax(logits: &[f32], mask: &[bool]) -> Vec<f32> {
    let max = logits
        .iter()
        .zip(mask)
        .filter(|(_, &m)| m)
        .map(|(&l, _)| l)
        .fold(f32::NEG_INFINITY, f32::max);
    let exps: Vec<f32> = logits
        .iter()
        .zip(mask)
        .map(|(&l, &m)| if m { (l - max).exp() } else { 0.0 })
        .collect();
    let sum: f32 = exps.iter().sum();
    exps.into_iter().map(|e| e / sum).collect()
}

impl Bot for NeuralBot {
    fn name(&self) -> &str {
        &self.name
    }

    fn choose(&mut self, view: &PlayerView) -> Action {
        if view.legal.len() == 1 {
            return view.legal[0];
        }
        let mask = legal_mask(view);
        let (logits, _) = self.net.forward(&encode(view));
        let index = if self.temperature == 0.0 {
            (0..ACTION_SIZE)
                .filter(|&i| mask[i])
                .max_by(|&a, &b| logits[a].total_cmp(&logits[b]))
                .expect("at least one legal action")
        } else {
            let scaled: Vec<f32> = logits.iter().map(|l| l / self.temperature).collect();
            let probs = masked_softmax(&scaled, &mask);
            let mut pick = self.rng.gen::<f32>();
            let mut chosen = None;
            for (i, &p) in probs.iter().enumerate() {
                if mask[i] {
                    chosen = Some(i);
                    if pick < p {
                        break;
                    }
                    pick -= p;
                }
            }
            chosen.expect("at least one legal action")
        };
        action_from_index(index)
    }
}
