use engine::constants::BRL;
use engine::state::{Action, GameMode, GameState, GameStatus, SaleMode};
use engine::valuation::renovation_cost_cents;
use engine::{RunSummary, replay};
use serde::Serialize;

#[derive(Serialize)]
struct GoldenCase {
    name: &'static str,
    seed_hex: String,
    mode: GameMode,
    actions: Vec<Action>,
    expected: RunSummary,
}

fn simulate_full_coverage(seed: u64, mode: GameMode) -> (Vec<Action>, RunSummary) {
    let mut state = GameState::new(seed, mode);
    let mut actions = Vec::new();
    let mut borrowed_once = false;
    let mut repaid_once = false;
    let mut rejected_once = false;

    while state.status == GameStatus::Active {
        // 1. Responde propostas pendentes (rejeita a primeira, aceita as demais)
        let pending: Vec<u32> = state
            .properties
            .iter()
            .filter(|p| p.pending_offer_price_cents.is_some())
            .map(|p| p.id)
            .collect();
        for id in pending {
            let accept = if !rejected_once {
                rejected_once = true;
                false
            } else {
                true
            };
            let act = Action::RespondOffer { prop_id: id, accept };
            state.apply_action(act).unwrap();
            actions.push(act);
        }

        // 2. Exercita Borrow no ciclo 3 e Repay parcial no ciclo 6
        if state.cycle == 3 && !borrowed_once {
            let act = Action::Borrow {
                amount_cents: 100_000 * BRL,
            };
            if state.apply_action(act).is_ok() {
                actions.push(act);
                borrowed_once = true;
            }
        }
        if state.cycle == 6 && borrowed_once && !repaid_once && state.debt_cents >= 40_000 * BRL {
            let act = Action::Repay {
                amount_cents: 40_000 * BRL,
            };
            if state.apply_action(act).is_ok() {
                actions.push(act);
                repaid_once = true;
            }
        }

        // 3. Exercita SetSaleMode (Normal e FireSale) em ciclos específicos
        if state.cycle == 10 {
            if let Some(id) = state.properties.first().map(|p| p.id) {
                let act = Action::SetSaleMode {
                    prop_id: id,
                    mode: SaleMode::Normal,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        } else if state.cycle == 18 {
            if let Some(id) = state.properties.first().map(|p| p.id) {
                let act = Action::SetSaleMode {
                    prop_id: id,
                    mode: SaleMode::FireSale,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        // 4. Reforma imóveis abaixo de 70%
        let to_reno: Vec<(u32, engine::constants::CityId, u8)> = state
            .properties
            .iter()
            .filter(|p| p.condition <= 70)
            .map(|p| (p.id, p.city, p.condition))
            .collect();
        for (id, city, cond) in to_reno {
            let cost = renovation_cost_cents(city, cond, 100);
            if state.cash_cents >= cost {
                let act = Action::Renovate {
                    prop_id: id,
                    target_condition: 100,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        // 5. Compra até 6 imóveis mantendo reserva de R$ 30k
        if state.properties.len() < 6 {
            for offer in state.current_offers() {
                if !offer.sold && state.cash_cents >= offer.price_cents + 30_000 * BRL {
                    let act = Action::Buy {
                        offer_index: offer.index,
                    };
                    state.apply_action(act).unwrap();
                    actions.push(act);
                    if state.properties.len() >= 6 {
                        break;
                    }
                }
            }
        }

        let adv = Action::AdvanceCycle;
        state.apply_action(adv).unwrap();
        actions.push(adv);
    }

    let summary = replay(seed, mode, &actions).expect("replay nativo válido");
    (actions, summary)
}

fn main() {
    let specs = [
        ("standard_seed_42", 42u64, GameMode::Standard),
        ("daily_seed_deadbeef", 0xDEAD_BEEF_CAFE_BABEu64, GameMode::Daily),
        ("standard_high_bits", 0xFEDC_BA98_7654_3210u64, GameMode::Standard),
    ];

    let cases: Vec<GoldenCase> = specs
        .into_iter()
        .map(|(name, seed, mode)| {
            let (actions, expected) = simulate_full_coverage(seed, mode);
            GoldenCase {
                name,
                seed_hex: format!("{seed:016x}"),
                mode,
                actions,
                expected,
            }
        })
        .collect();

    println!("{}", serde_json::to_string(&cases).unwrap());
}
