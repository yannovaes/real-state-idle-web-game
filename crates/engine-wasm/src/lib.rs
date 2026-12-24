use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn engine_version() -> u32 {
    engine::ENGINE_VERSION
}
