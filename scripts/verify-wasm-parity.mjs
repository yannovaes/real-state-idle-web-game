import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wasmJsPath = path.join(root, 'web/src/wasm/engine_wasm.js');
const wasmBinPath = path.join(root, 'web/src/wasm/engine_wasm_bg.wasm');

const { initSync, engine_version, replay_json, WasmGame } = await import(wasmJsPath);
initSync({ module: readFileSync(wasmBinPath) });

const raw = execSync('cargo run --quiet -p engine --example dump_golden', {
  cwd: root,
  encoding: 'utf8',
});
const cases = JSON.parse(raw);

console.log(`Validando paridade Nativo <-> WASM (engine v${engine_version()}) em ${cases.length} runs...`);

for (const c of cases) {
  const actionsStr = JSON.stringify(c.actions);

  // 1. replay_json() direto no WASM
  const wasmReplay = JSON.parse(replay_json(c.seed_hex, c.mode, actionsStr));
  assert.deepStrictEqual(wasmReplay, c.expected, `[${c.name}] replay_json divergiu do nativo`);

  // 2. Passo a passo via WasmGame (simulando cliques reais no navegador)
  const game = new WasmGame(c.seed_hex, c.mode);
  let lastSnap = JSON.parse(game.snapshot_json());
  for (const act of c.actions) {
    lastSnap = JSON.parse(game.apply_action_json(JSON.stringify(act)));
  }
  const stepSummary = JSON.parse(game.summary_json());
  assert.deepStrictEqual(stepSummary, c.expected, `[${c.name}] passo a passo divergiu do nativo`);
  assert.equal(lastSnap.net_worth_cents, c.expected.final_net_worth_cents);
  assert.equal(lastSnap.status, c.expected.outcome);
  assert.deepStrictEqual(JSON.parse(game.actions_json()), c.actions);
  game.free();

  // 3. Reconstrução via WasmGame.from_log() (simulando F5 no meio/fim da run)
  const restored = WasmGame.from_log(c.seed_hex, c.mode, actionsStr);
  const restoredSummary = JSON.parse(restored.summary_json());
  assert.deepStrictEqual(restoredSummary, c.expected, `[${c.name}] from_log divergiu do nativo`);
  restored.free();

  console.log(
    `  OK  ${c.name.padEnd(20)} | ações=${String(c.actions.length).padStart(3)} | ` +
      `ciclo=${c.expected.final_cycle} | status=${c.expected.outcome.padEnd(8)} | ` +
      `patrimônio=R$ ${(c.expected.final_net_worth_cents / 100).toFixed(2)}`,
  );
}

console.log('Paridade bit a bit 100% confirmada!');
