use engine::constants::{BRL, FitTier, ForecastKind, INITIAL_CASH_CENTS};
use engine::replay;
use engine::state::{Action, GameMode, GameState, GameStatus, PropertyStatus, SaleMode};
use engine::valuation::{renovation_cost_cents, sale_net_proceeds_cents};

fn run_diversified_passive(seed: u64) -> (GameState, Vec<Action>) {
    let mut state = GameState::new(seed, GameMode::Standard);
    let mut actions = Vec::new();
    let cash_reserve = 35_000 * BRL;

    while state.status == GameStatus::Active {
        // 1. Reforma preventivamente antes de cair na zona de processo (<= 50)
        let to_renovate: Vec<(u32, engine::constants::CityId, u8)> = state
            .properties
            .iter()
            .filter(|p| p.condition <= 58)
            .map(|p| (p.id, p.city, p.condition))
            .collect();

        for (id, city, cond) in to_renovate {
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

        // 2. Compra diversificada (1 por cidade; prefere Ideal, aceita Médio no começo ou barganha)
        let mut offers = state.current_offers();
        offers.sort_by_key(|o| {
            let tier_rank = match o.fit_tier {
                FitTier::Ideal => 0,
                FitTier::Medium => 1,
                FitTier::Bad => 2,
            };
            (tier_rank, o.spread_bps)
        });

        for offer in offers {
            if offer.sold || offer.fit_tier == FitTier::Bad {
                continue;
            }
            if state.properties.iter().any(|p| p.city == offer.city) {
                continue;
            }
            let allow_medium = offer.fit_tier == FitTier::Medium
                && (state.cycle <= 6 || offer.spread_bps <= -500);
            if (offer.fit_tier == FitTier::Ideal || allow_medium)
                && state.cash_cents >= offer.price_cents + cash_reserve
            {
                let act = Action::Buy {
                    offer_index: offer.index,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        let adv = Action::AdvanceCycle;
        state.apply_action(adv).unwrap();
        actions.push(adv);
    }

    (state, actions)
}

fn run_diversified_active(seed: u64) -> (GameState, Vec<Action>) {
    let mut state = GameState::new(seed, GameMode::Standard);
    let mut actions = Vec::new();
    let cash_reserve = 30_000 * BRL;

    while state.status == GameStatus::Active {
        // 1. Aceita propostas com lucro líquido >= 12% sobre o pago
        let pending: Vec<(u32, i64, i64)> = state
            .properties
            .iter()
            .filter_map(|p| {
                p.pending_offer_price_cents
                    .map(|o| (p.id, o, p.purchase_price_cents))
            })
            .collect();
        for (id, gross, paid) in pending {
            let accept = sale_net_proceeds_cents(gross) >= (paid * 112) / 100;
            let act = Action::RespondOffer { prop_id: id, accept };
            state.apply_action(act).unwrap();
            actions.push(act);
        }

        // 2. Lista à venda (Normal) imóveis em cidades supervalorizadas (>= 1,28x)
        let sale_updates: Vec<(u32, SaleMode, SaleMode)> = state
            .properties
            .iter()
            .map(|p| {
                let mult = state.cities[p.city.index()].price_mult_bps;
                let target = if mult >= 12_800 && state.cycle <= 36 {
                    SaleMode::Normal
                } else {
                    SaleMode::None
                };
                (p.id, p.sale_mode, target)
            })
            .collect();
        for (id, cur, target) in sale_updates {
            if cur != target {
                let act = Action::SetSaleMode {
                    prop_id: id,
                    mode: target,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        // 3. Reforma antes de entrar na faixa de multa fiscal (<= 60)
        let to_renovate: Vec<(u32, engine::constants::CityId, u8)> = state
            .properties
            .iter()
            .filter(|p| p.status != PropertyStatus::ForSale && p.condition <= 62)
            .map(|p| (p.id, p.city, p.condition))
            .collect();
        for (id, city, cond) in to_renovate {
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

        // 4. Compra diversificada + reinveste lucros em Ideais/barganhas
        let mut market = state.current_offers();
        market.sort_by_key(|o| {
            let r = match o.fit_tier {
                FitTier::Ideal => 0,
                FitTier::Medium => 1,
                FitTier::Bad => 2,
            };
            (r, o.spread_bps)
        });
        for offer in market {
            if offer.sold || offer.fit_tier == FitTier::Bad {
                continue;
            }
            let count_in_city = state
                .properties
                .iter()
                .filter(|p| p.city == offer.city)
                .count();
            if count_in_city >= 2 {
                continue;
            }
            let ok = (offer.fit_tier == FitTier::Ideal && offer.spread_bps <= 600)
                || (count_in_city == 0
                    && offer.fit_tier == FitTier::Medium
                    && (state.cycle <= 6 || offer.spread_bps <= -600));
            if ok && state.cash_cents >= offer.price_cents + cash_reserve {
                let act = Action::Buy {
                    offer_index: offer.index,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        let adv = Action::AdvanceCycle;
        state.apply_action(adv).unwrap();
        actions.push(adv);
    }

    (state, actions)
}

fn run_leveraged_speculator(seed: u64) -> (GameState, Vec<Action>) {
    let mut state = GameState::new(seed, GameMode::Standard);
    let mut actions = Vec::new();

    while state.status == GameStatus::Active {
        // 1. Aceita propostas lucrativas (>= +10%) ou realiza liquidez em aperto monetário
        let tight = state.is_credit_tight();
        let pending: Vec<(u32, i64, i64)> = state
            .properties
            .iter()
            .filter_map(|p| {
                p.pending_offer_price_cents
                    .map(|o| (p.id, o, p.purchase_price_cents))
            })
            .collect();
        for (id, gross, paid) in pending {
            let net = sale_net_proceeds_cents(gross);
            let accept = net >= (paid * 110) / 100 || (tight && net >= (paid * 95) / 100);
            let act = Action::RespondOffer { prop_id: id, accept };
            state.apply_action(act).unwrap();
            actions.push(act);
        }

        // 2. Quita dívida em aperto monetário ou quando sobra caixa
        if state.debt_cents > 0 {
            let target_reserve = if tight { 20_000 * BRL } else { 140_000 * BRL };
            let surplus = (state.cash_cents - target_reserve).max(0);
            let pay = state.debt_cents.min(surplus);
            if pay > 0 {
                let act = Action::Repay { amount_cents: pay };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        // 3. Coloca à venda na alta (>= 1,22x) ou para desalavancar no aperto monetário
        let sale_updates: Vec<(u32, SaleMode, SaleMode)> = state
            .properties
            .iter()
            .map(|p| {
                let mult = state.cities[p.city.index()].price_mult_bps;
                let target = if mult >= 12_200 && state.cycle <= 37 {
                    SaleMode::Normal
                } else {
                    SaleMode::None
                };
                (p.id, p.sale_mode, target)
            })
            .collect();
        for (id, cur, target) in sale_updates {
            if cur != target {
                let act = Action::SetSaleMode {
                    prop_id: id,
                    mode: target,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        // 4. Reforma antes de entrar em risco de processo (<= 52)
        let to_renovate: Vec<(u32, engine::constants::CityId, u8)> = state
            .properties
            .iter()
            .filter(|p| p.status != PropertyStatus::ForSale && p.condition <= 52)
            .map(|p| (p.id, p.city, p.condition))
            .collect();
        for (id, city, cond) in to_renovate {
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

        // 5. Alavanca em cidades com previsão positiva ou barganhas fortes (<= -8%)
        let bull_cities: Vec<_> = state
            .active_forecasts
            .iter()
            .filter(|f| {
                matches!(
                    f.kind,
                    ForecastKind::NovoCurso
                        | ForecastKind::NovaLinhaMetro
                        | ForecastKind::SafraRecorde
                        | ForecastKind::AltaTemporada
                )
            })
            .filter_map(|f| f.target_city)
            .collect();

        for offer in state.current_offers() {
            if offer.sold || offer.fit_tier == FitTier::Bad || state.cycle > 34 {
                continue;
            }
            let attractive = (bull_cities.contains(&offer.city) && offer.spread_bps <= 500)
                || (offer.fit_tier == FitTier::Ideal && offer.spread_bps <= -300)
                || offer.spread_bps <= -900;
            if !attractive {
                continue;
            }

            let min_reserve = 30_000 * BRL;
            if state.cash_cents < offer.price_cents + min_reserve && !tight {
                let needed = offer.price_cents + min_reserve - state.cash_cents;
                let headroom = (state.max_allowed_debt() * 85 / 100 - state.debt_cents).max(0);
                if needed <= headroom {
                    let act = Action::Borrow {
                        amount_cents: needed,
                    };
                    if state.apply_action(act).is_ok() {
                        actions.push(act);
                    }
                }
            }
            if state.cash_cents >= offer.price_cents + min_reserve {
                let act = Action::Buy {
                    offer_index: offer.index,
                };
                state.apply_action(act).unwrap();
                actions.push(act);
            }
        }

        let adv = Action::AdvanceCycle;
        state.apply_action(adv).unwrap();
        actions.push(adv);
    }

    (state, actions)
}

fn print_report(name: &str, results: &[(GameState, usize)]) {
    let n = results.len() as f64;
    let mut net_worths: Vec<i64> = results.iter().map(|(s, _)| s.net_worth_cents).collect();
    net_worths.sort();

    let defeats = results
        .iter()
        .filter(|(s, _)| s.status != GameStatus::Won)
        .count();
    let bankrupts = results
        .iter()
        .filter(|(s, _)| s.status == GameStatus::Bankrupt)
        .count();
    let avg_nw = net_worths.iter().map(|&v| v as f64).sum::<f64>() / n;
    let median = net_worths[results.len() / 2];
    let p10 = net_worths[results.len() / 10];
    let p90 = net_worths[(results.len() * 9) / 10];
    let max_nw = *net_worths.last().unwrap();
    let avg_actions = results.iter().map(|(_, a)| *a as f64).sum::<f64>() / n;
    let avg_props = results
        .iter()
        .map(|(s, _)| s.properties.len() as f64)
        .sum::<f64>()
        / n;
    let avg_lawsuits = results
        .iter()
        .map(|(s, _)| s.stats.lawsuits_count as f64)
        .sum::<f64>()
        / n;
    let avg_auctions = results
        .iter()
        .map(|(s, _)| s.stats.forced_auctions_count as f64)
        .sum::<f64>()
        / n;
    let avg_rent = results
        .iter()
        .map(|(s, _)| s.stats.total_rent_collected_cents as f64)
        .sum::<f64>()
        / n;
    let avg_iptu = results
        .iter()
        .map(|(s, _)| s.stats.total_iptu_paid_cents as f64)
        .sum::<f64>()
        / n;
    let avg_reno = results
        .iter()
        .map(|(s, _)| s.stats.total_renovations_paid_cents as f64)
        .sum::<f64>()
        / n;
    let avg_infl = results
        .iter()
        .map(|(s, _)| s.stats.total_inflation_lost_cents as f64)
        .sum::<f64>()
        / n;

    println!("\n=== {name} ({} runs) ===", results.len());
    println!(
        "  Derrota (< R$ 500k): {:5.1}% | Falência (< R$ 300k): {:5.1}%",
        (defeats as f64 / n) * 100.0,
        (bankrupts as f64 / n) * 100.0
    );
    println!(
        "  Patrimônio -> Média: R$ {:>9.0} | Mediana: R$ {:>9.0}",
        avg_nw / 100.0,
        median as f64 / 100.0
    );
    println!(
        "  Percentis  -> P10:   R$ {:>9.0} | P90:     R$ {:>9.0} | Max: R$ {:>9.0}",
        p10 as f64 / 100.0,
        p90 as f64 / 100.0,
        max_nw as f64 / 100.0
    );
    println!(
        "  Médias     -> Imóveis finais: {:.2} | Ações: {:.1} | Processos: {:.2} | Leilões: {:.2}",
        avg_props, avg_actions, avg_lawsuits, avg_auctions
    );
    println!(
        "  Fluxo méd. -> Aluguel: R$ {:.0} | IPTU: R$ {:.0} | Reforma: R$ {:.0} | Inflação: R$ {:.0}",
        avg_rent / 100.0,
        avg_iptu / 100.0,
        avg_reno / 100.0,
        avg_infl / 100.0
    );
}

#[test]
fn replay_bate_bit_a_bit_e_bloqueia_trapaça() {
    let (state, actions) = run_diversified_passive(42);
    let replayed = replay(42, GameMode::Standard, &actions).expect("replay válido");
    assert_eq!(replayed.final_net_worth_cents, state.net_worth_cents);
    assert_eq!(replayed.outcome, state.status);
    assert_eq!(replayed.final_cycle, state.cycle);

    let bad = vec![Action::Buy { offer_index: 99 }];
    assert!(replay(42, GameMode::Standard, &bad).is_err());

    assert!(replay(42, GameMode::Standard, &actions[..actions.len() - 1]).is_err());
    assert!(INITIAL_CASH_CENTS > 0);
}

#[test]
fn monte_carlo_2000_runs() {
    let runs = 2_000u64;
    let mut passive = Vec::with_capacity(runs as usize);
    let mut active = Vec::with_capacity(runs as usize);
    let mut leveraged = Vec::with_capacity(runs as usize);

    for i in 1..=runs {
        let seed = i.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let (sp, ap) = run_diversified_passive(seed);
        let (sa, aa) = run_diversified_active(seed);
        let (sl, al) = run_leveraged_speculator(seed);
        passive.push((sp, ap.len()));
        active.push((sa, aa.len()));
        leveraged.push((sl, al.len()));
    }

    print_report("Diversificado Passivo", &passive);
    print_report("Diversificado Ativo (realiza lucro)", &active);
    print_report("Especulador Alavancado", &leveraged);
}

#[test]
fn nao_fazer_nada_perde_por_inflacao() {
    let actions = vec![Action::AdvanceCycle; 40];
    let summary = replay(42, GameMode::Standard, &actions).expect("replay válido");
    assert_eq!(summary.outcome, GameStatus::Lost);
    assert!(summary.final_net_worth_cents < 340_000 * BRL);
    assert!(summary.final_net_worth_cents > 330_000 * BRL);
    assert_eq!(
        summary.final_net_worth_cents + summary.stats.total_inflation_lost_cents,
        INITIAL_CASH_CENTS
    );
}
