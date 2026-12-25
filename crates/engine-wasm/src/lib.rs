use engine::{Action, GameMode, GameState, replay};
use wasm_bindgen::prelude::*;

fn parse_seed(seed_hex: &str) -> Result<u64, JsValue> {
    let cleaned = seed_hex.trim().trim_start_matches("0x");
    u64::from_str_radix(cleaned, 16)
        .map_err(|_| JsValue::from_str("seed_hex inválida (esperado hexadecimal u64)"))
}

fn parse_mode(mode: &str) -> Result<GameMode, JsValue> {
    match mode {
        "standard" => Ok(GameMode::Standard),
        "daily" => Ok(GameMode::Daily),
        "rush_5m" => Ok(GameMode::Rush5m),
        _ => Err(JsValue::from_str("mode inválido (use 'standard' ou 'daily')")),
    }
}

#[wasm_bindgen]
pub fn engine_version() -> u32 {
    engine::ENGINE_VERSION
}

#[wasm_bindgen]
pub fn replay_json(seed_hex: &str, mode: &str, actions_json: &str) -> Result<String, JsValue> {
    let seed = parse_seed(seed_hex)?;
    let mode = parse_mode(mode)?;
    let actions: Vec<Action> = serde_json::from_str(actions_json)
        .map_err(|e| JsValue::from_str(&format!("actions_json inválido: {e}")))?;

    let summary = replay(seed, mode, &actions)
        .map_err(|e| JsValue::from_str(&format!("replay falhou: {e}")))?;

    serde_json::to_string(&summary)
        .map_err(|e| JsValue::from_str(&format!("erro ao serializar summary: {e}")))
}

#[wasm_bindgen]
pub struct WasmGame {
    state: GameState,
    actions: Vec<Action>,
}

#[wasm_bindgen]
impl WasmGame {
    #[wasm_bindgen(constructor)]
    pub fn new(seed_hex: &str, mode: &str) -> Result<WasmGame, JsValue> {
        let seed = parse_seed(seed_hex)?;
        let mode = parse_mode(mode)?;
        Ok(Self {
            state: GameState::new(seed, mode),
            actions: Vec::new(),
        })
    }

    /// Reconstrói uma partida em andamento a partir do log salvo no localStorage (F5).
    pub fn from_log(seed_hex: &str, mode: &str, actions_json: &str) -> Result<WasmGame, JsValue> {
        let seed = parse_seed(seed_hex)?;
        let mode = parse_mode(mode)?;
        let actions: Vec<Action> = serde_json::from_str(actions_json)
            .map_err(|e| JsValue::from_str(&format!("actions_json inválido: {e}")))?;

        let mut state = GameState::new(seed, mode);
        for &action in &actions {
            state
                .apply_action(action)
                .map_err(|e| JsValue::from_str(&format!("ação ilegal no log: {e}")))?;
        }
        Ok(Self { state, actions })
    }

    pub fn apply_action_json(&mut self, action_json: &str) -> Result<String, JsValue> {
        let action: Action = serde_json::from_str(action_json)
            .map_err(|e| JsValue::from_str(&format!("action_json inválido: {e}")))?;
        self.state
            .apply_action(action)
            .map_err(|e| JsValue::from_str(&format!("{e}")))?;
        self.actions.push(action);
        self.snapshot_json()
    }

    pub fn snapshot_json(&self) -> Result<String, JsValue> {
        serde_json::to_string(&self.state.snapshot())
            .map_err(|e| JsValue::from_str(&format!("erro ao serializar snapshot: {e}")))
    }

    pub fn actions_json(&self) -> Result<String, JsValue> {
        serde_json::to_string(&self.actions)
            .map_err(|e| JsValue::from_str(&format!("erro ao serializar actions: {e}")))
    }

    pub fn summary_json(&self) -> Result<String, JsValue> {
        serde_json::to_string(&self.state.summary(self.actions.len()))
            .map_err(|e| JsValue::from_str(&format!("erro ao serializar summary: {e}")))
    }
}
