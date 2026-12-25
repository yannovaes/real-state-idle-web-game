use crate::constants::{
    BANKRUPTCY_THRESHOLD_CENTS, BPS_ONE, CITY_COUNT, CityId, EXEMPLARY_COND_BONUS,
    EXEMPLARY_MIN_CONDITION, EXEMPLARY_TENANT_CHANCE_BPS, FISCAL_FINE_MAX_CONDITION,
    FLASH_FLOOD_CITY_WEIGHTS, FLOOD_CITY_WEIGHTS, FORECAST_SPECS, ForecastKind,
    INITIAL_CASH_CENTS, LAST_FORECAST_CYCLE, MASS_DEFAULT_PROP_CHANCE_BPS,
    RUMOR_PRICING_BPS, RUSH_MAX_CYCLES, RUSH_TARGET_NET_WORTH_CENTS, SURPRISE_SPECS, SurpriseKind,
    TOTAL_CYCLES, fit_bps, fit_tier, forecast_spec,
    forecast_weight_for_cycle, is_small_exit_candidate, reoccupy_chance_bps, spontaneous_offer_chance_bps,
    seasonal_rent_delta_bps, surprise_chance_bps,
};
use crate::market::{generate_market_offers, generate_sale_offer_cents};
use crate::prng::Rng;
use crate::state::{
    Action, ActiveEffect, CityState, CycleEvent, EventCategory, Forecast, GameError, GameMode,
    GameState, GameStatus, HistoryPoint, MarketOffer, Property, PropertyStatus, RunStats,
    RunSummary,
};
use crate::valuation::{
    cash_inflation_loss_cents, clamp_iptu_multiplier_bps, clamp_multiplier_bps, cycle_iptu_cents, cycle_rent_cents,
    exemplary_rent_bonus_cents, fiscal_fine_cents, forced_auction_net_cents,
    lawsuit_penalty_cents, lawsuit_probability_bps, loan_interest_cents, max_debt_cents, mul_bps,
    property_market_value_cents, renovation_cost_cents, revert_multiplier_to_mean,
    sale_net_proceeds_cents,
};

/// Rebote adicional no preço quando uma previsão positiva falha (pune quem perseguiu boato).
const FAILED_BULLISH_REBOUND_BPS: i64 = -500;

impl GameState {
    pub fn new(seed: u64, mode: GameMode) -> Self {
        let cities = [
            CityState::initial(CityId::Universitaria),
            CityState::initial(CityId::Metropole),
            CityState::initial(CityId::Suburbio),
            CityState::initial(CityId::RuralAgro),
            CityState::initial(CityId::Litoral),
        ];

        let mut state = Self {
            seed,
            mode,
            rng_state: seed,
            cycle: 1,
            status: GameStatus::Active,
            cash_cents: INITIAL_CASH_CENTS,
            debt_cents: 0,
            net_worth_cents: INITIAL_CASH_CENTS,
            cycle_start_net_worth_cents: INITIAL_CASH_CENTS,
            next_prop_id: 1,
            next_forecast_id: 1,
            cities,
            properties: Vec::new(),
            active_forecasts: Vec::new(),
            active_effects: Vec::new(),
            bought_offer_indices: Vec::new(),
            last_cycle_events: Vec::new(),
            history: vec![HistoryPoint {
                cycle: 0,
                cash_cents: INITIAL_CASH_CENTS,
                debt_cents: 0,
                net_worth_cents: INITIAL_CASH_CENTS,
                property_count: 0,
            }],
            stats: RunStats::default(),
        };

        let mut rng = Rng::new(state.rng_state);
        state.announce_forecast(&mut rng);
        state.rng_state = rng.state();
        state.recompute_net_worth(false);
        state
    }

    pub fn current_offers(&self) -> Vec<MarketOffer> {
        generate_market_offers(self.seed, self.cycle, &self.cities, &self.bought_offer_indices, self.cycle_start_net_worth_cents)
    }

    pub fn city_rent_effect_bps(&self, city: CityId) -> i64 {
        self.active_effects
            .iter()
            .filter(|e| e.city.is_none() || e.city == Some(city))
            .map(|e| e.rent_delta_bps)
            .sum()
    }

    pub fn city_iptu_mult_bps(&self, city: CityId) -> i64 {
        let delta: i64 = self
            .active_effects
            .iter()
            .filter(|e| e.city.is_none() || e.city == Some(city))
            .map(|e| e.iptu_delta_bps)
            .sum();
        clamp_iptu_multiplier_bps(BPS_ONE + delta)
    }

    pub fn city_vacancy_extra_bps(&self, city: CityId) -> i64 {
        self.active_effects
            .iter()
            .filter(|e| e.city.is_none() || e.city == Some(city))
            .map(|e| e.vacancy_extra_bps)
            .sum()
    }

    pub fn is_credit_tight(&self) -> bool {
        self.active_effects.iter().any(|e| e.doubles_interest)
    }

    pub fn property_market_value(&self, prop: &Property) -> i64 {
        property_market_value_cents(
            prop.city,
            prop.scale,
            self.cities[prop.city.index()].price_mult_bps,
            prop.condition,
        )
    }

    pub fn max_allowed_debt(&self) -> i64 {
        max_debt_cents(self.net_worth_cents)
    }

    pub fn apply_action(&mut self, action: Action) -> Result<(), GameError> {
        if self.status != GameStatus::Active {
            return Err(GameError::GameNotActive);
        }

        match action {
            Action::Buy { offer_index } => self.do_buy(offer_index),
            Action::Renovate {
                prop_id,
                target_condition,
            } => self.do_renovate(prop_id, target_condition),
            Action::Liquidate { prop_id } => self.do_liquidate(prop_id),
            Action::RespondOffer { prop_id, accept } => self.do_respond_offer(prop_id, accept),
            Action::Borrow { amount_cents } => self.do_borrow(amount_cents),
            Action::Repay { amount_cents } => self.do_repay(amount_cents),
            Action::AdvanceCycle => {
                self.do_advance_cycle();
                Ok(())
            }
        }
    }

    pub fn summary(&self, actions_count: usize) -> RunSummary {
        RunSummary {
            final_net_worth_cents: self.net_worth_cents,
            final_cycle: self.cycle,
            outcome: self.status,
            actions_count,
            stats: self.stats.clone(),
        }
    }

    fn do_buy(&mut self, offer_index: u8) -> Result<(), GameError> {
        if self.bought_offer_indices.contains(&offer_index) {
            return Err(GameError::OfferAlreadyBought);
        }
        let offers = self.current_offers();
        let offer = offers
            .into_iter()
            .find(|o| o.index == offer_index)
            .ok_or(GameError::InvalidOfferIndex)?;

        if self.cash_cents < offer.price_cents {
            return Err(GameError::InsufficientCash);
        }

        self.cash_cents -= offer.price_cents;
        let id = self.next_prop_id;
        self.next_prop_id += 1;
        self.properties.push(Property {
            id,
            city: offer.city,
            prop_type: offer.prop_type,
            scale: offer.scale,
            purchase_price_cents: offer.price_cents,
            condition: 100,
            status: PropertyStatus::Rented,
            pending_offer_price_cents: None,
            acquired_cycle: self.cycle,
        });
        self.bought_offer_indices.push(offer_index);
        self.stats.properties_bought += 1;
        self.recompute_net_worth(false);
        Ok(())
    }

    fn do_renovate(&mut self, prop_id: u32, target_condition: u8) -> Result<(), GameError> {
        if target_condition > 100 {
            return Err(GameError::InvalidTargetCondition);
        }
        let prop_idx = self
            .properties
            .iter()
            .position(|p| p.id == prop_id)
            .ok_or(GameError::PropertyNotFound)?;
        let current = self.properties[prop_idx].condition;
        if target_condition <= current {
            return Err(GameError::InvalidTargetCondition);
        }
        let cost = renovation_cost_cents(self.properties[prop_idx].city, self.properties[prop_idx].scale, current, target_condition);
        if self.cash_cents < cost {
            return Err(GameError::InsufficientCash);
        }

        self.cash_cents -= cost;
        self.properties[prop_idx].condition = target_condition;
        self.stats.total_renovations_paid_cents += cost;
        self.recompute_net_worth(false);
        Ok(())
    }

    fn do_liquidate(&mut self, prop_id: u32) -> Result<(), GameError> {
        let prop_idx = self
            .properties
            .iter()
            .position(|p| p.id == prop_id)
            .ok_or(GameError::PropertyNotFound)?;

        let prop = self.properties.remove(prop_idx);
        let market_val = property_market_value_cents(
            prop.city,
            prop.scale,
            self.cities[prop.city.index()].price_mult_bps,
            prop.condition,
        );
        let proceeds = forced_auction_net_cents(market_val);
        self.cash_cents += proceeds;
        self.stats.properties_sold += 1;
        self.last_cycle_events.push(CycleEvent {
            cycle: self.cycle,
            category: EventCategory::Market,
            city: Some(prop.city),
            prop_id: Some(prop.id),
            amount_cents: proceeds,
            description: format!(
                "{} liquidado imediatamente (-25% deságio + 5% corretagem)",
                prop.prop_type.scaled_display_name(prop.scale)
            ),
        });
        self.recompute_net_worth(false);
        Ok(())
    }

    fn do_respond_offer(&mut self, prop_id: u32, accept: bool) -> Result<(), GameError> {
        let prop_idx = self
            .properties
            .iter()
            .position(|p| p.id == prop_id)
            .ok_or(GameError::PropertyNotFound)?;
        let offer_price = self.properties[prop_idx]
            .pending_offer_price_cents
            .ok_or(GameError::NoPendingOffer)?;

        if accept {
            let prop = self.properties.remove(prop_idx);
            let net = sale_net_proceeds_cents(offer_price);
            self.cash_cents += net;
            self.stats.properties_sold += 1;
            self.last_cycle_events.push(CycleEvent {
                cycle: self.cycle,
                category: EventCategory::Market,
                city: Some(prop.city),
                prop_id: Some(prop.id),
                amount_cents: net,
                description: format!("{} vendido (líquido pós-corretagem)", prop.prop_type.scaled_display_name(prop.scale)),
            });
            self.recompute_net_worth(false);
        } else {
            self.properties[prop_idx].pending_offer_price_cents = None;
        }
        Ok(())
    }

    fn do_borrow(&mut self, amount_cents: i64) -> Result<(), GameError> {
        if amount_cents <= 0 {
            return Err(GameError::InvalidAmount);
        }
        self.recompute_net_worth(false);
        let new_debt = self
            .debt_cents
            .checked_add(amount_cents)
            .ok_or(GameError::ArithmeticOverflow)?;
        if new_debt > max_debt_cents(self.net_worth_cents) {
            return Err(GameError::DebtLimitExceeded);
        }
        let new_cash = self
            .cash_cents
            .checked_add(amount_cents)
            .ok_or(GameError::ArithmeticOverflow)?;
        self.debt_cents = new_debt;
        self.cash_cents = new_cash;
        self.recompute_net_worth(false);
        Ok(())
    }

    fn do_repay(&mut self, amount_cents: i64) -> Result<(), GameError> {
        if amount_cents <= 0 {
            return Err(GameError::InvalidAmount);
        }
        if amount_cents > self.debt_cents {
            return Err(GameError::ExceedsDebt);
        }
        if amount_cents > self.cash_cents {
            return Err(GameError::InsufficientCash);
        }
        self.debt_cents -= amount_cents;
        self.cash_cents -= amount_cents;
        self.recompute_net_worth(false);
        Ok(())
    }

    fn do_advance_cycle(&mut self) {
        let mut rng = Rng::new(self.rng_state);
        self.last_cycle_events.clear();

        // 0. Fotografa condição no início do ciclo (risco jurídico fiel ao HUD).
        let start_conditions: Vec<(u32, u8)> = self
            .properties
            .iter()
            .map(|p| (p.id, p.condition))
            .collect();

        // 1. Propostas pendentes não respondidas expiram.
        for prop in &mut self.properties {
            prop.pending_offer_price_cents = None;
        }

        // 2. Resolução de previsões vencendo neste ciclo + evento surpresa.
        self.resolve_due_forecasts(&mut rng);
        let defaulted_ids = self.roll_surprise_event(&mut rng);

        // 3. Rotina dos imóveis (desgaste, inadimplência, processo, exemplar, vacância).
        let mut skip_rent_ids: Vec<u32> = Vec::new();
        let mut rent_bonus_ids: Vec<u32> = Vec::new();

        for idx in 0..self.properties.len() {
            let city = self.properties[idx].city;
            let wear = city.spec().wear_per_cycle;
            self.properties[idx].condition = self.properties[idx].condition.saturating_sub(wear);


            let prop_id = self.properties[idx].id;
            if defaulted_ids.contains(&prop_id) {
                self.properties[idx].status = PropertyStatus::Vacant;
                skip_rent_ids.push(prop_id);
                self.last_cycle_events.push(CycleEvent {
                    cycle: self.cycle,
                    category: EventCategory::Vacancy,
                    city: Some(city),
                    prop_id: Some(prop_id),
                    amount_cents: 0,
                    description: "Inquilino inadimplente despejado (imóvel vago)".to_string(),
                });
                continue;
            }

            let vacancy_extra = self.city_vacancy_extra_bps(city);
            match self.properties[idx].status {
                PropertyStatus::Rented => {
                    let cond = self.properties[idx].condition;
                    let start_cond = start_conditions
                        .iter()
                        .find(|&&(id, _)| id == prop_id)
                        .map(|&(_, c)| c)
                        .unwrap_or(100);
                    let lawsuit_prob = lawsuit_probability_bps(start_cond);
                    if lawsuit_prob > 0 && rng.chance_bps(lawsuit_prob) {
                        let penalty = lawsuit_penalty_cents(city, self.properties[idx].scale, start_cond);
                        self.cash_cents -= penalty;
                        self.stats.total_lawsuits_paid_cents += penalty;
                        self.stats.lawsuits_count += 1;
                        self.properties[idx].status = PropertyStatus::Vacant;
                        skip_rent_ids.push(prop_id);
                        self.last_cycle_events.push(CycleEvent {
                            cycle: self.cycle,
                            category: EventCategory::Lawsuit,
                            city: Some(city),
                            prop_id: Some(prop_id),
                            amount_cents: -penalty,
                            description: format!(
                                "Ação judicial em {} (condição {cond}%)",
                                self.properties[idx].prop_type.scaled_display_name(self.properties[idx].scale)
                            ),
                        });
                    } else if cond >= EXEMPLARY_MIN_CONDITION
                        && rng.chance_bps(EXEMPLARY_TENANT_CHANCE_BPS)
                    {
                        if rng.chance_bps(5_000) {
                            self.properties[idx].condition =
                                cond.saturating_add(EXEMPLARY_COND_BONUS).min(100);
                        } else {
                            rent_bonus_ids.push(prop_id);
                        }
                    } else {
                        let leave_chance = (self.properties[idx].scale.tenant_leave_chance_bps() + vacancy_extra).clamp(0, BPS_ONE);
                        if rng.chance_bps(leave_chance) {
                            self.properties[idx].status = PropertyStatus::Vacant;
                            self.last_cycle_events.push(CycleEvent {
                                cycle: self.cycle,
                                category: EventCategory::Vacancy,
                                city: Some(city),
                                prop_id: Some(prop_id),
                                amount_cents: 0,
                                description: "Inquilino saiu (imóvel ficou vago)".to_string(),
                            });
                        }
                    }
                }
                PropertyStatus::Vacant => {
                    let tier = fit_tier(city, self.properties[idx].prop_type);
                    let reoccupy = (reoccupy_chance_bps(tier) - vacancy_extra).clamp(0, BPS_ONE);
                    if rng.chance_bps(reoccupy) {
                        self.properties[idx].status = PropertyStatus::Rented;
                    }
                }
            }
        }

        // 4. Fluxo de caixa (inflação sobre caixa parado no trimestre, aluguéis, IPTU e juros).
        let inflation_loss = cash_inflation_loss_cents(self.cash_cents);
        let mut cycle_rent_total = 0i64;
        let mut cycle_iptu_total = 0i64;

        for prop in &self.properties {
            let iptu_mult = self.city_iptu_mult_bps(prop.city);
            cycle_iptu_total += cycle_iptu_cents(prop.city, prop.scale, iptu_mult);

            if prop.status == PropertyStatus::Rented && !skip_rent_ids.contains(&prop.id) {
                let rent_mult = clamp_multiplier_bps(
                    self.cities[prop.city.index()].rent_mult_bps
                        + self.city_rent_effect_bps(prop.city),
                );
                let seasonal = seasonal_rent_delta_bps(prop.city, self.cycle);
                let mut rent = cycle_rent_cents(prop.city, prop.prop_type, prop.scale, rent_mult, seasonal);
                if rent_bonus_ids.contains(&prop.id) {
                    rent += exemplary_rent_bonus_cents(rent);
                }
                cycle_rent_total += rent;
            }
        }

        let interest = loan_interest_cents(self.debt_cents, self.is_credit_tight());

        self.cash_cents += cycle_rent_total;
        self.cash_cents -= cycle_iptu_total;
        self.cash_cents -= interest;
        self.cash_cents -= inflation_loss;

        self.stats.total_rent_collected_cents += cycle_rent_total;
        self.stats.total_iptu_paid_cents += cycle_iptu_total;
        self.stats.total_interest_paid_cents += interest;
        self.stats.total_inflation_lost_cents += inflation_loss;

        // 5. Solvência: Leilão Judicial Instantâneo se caixa ficar negativo.
        while self.cash_cents < 0 && !self.properties.is_empty() {
            // Liquida primeiro o imóvel de pior fit (desempate pelo menor id).
            let victim_idx = self
                .properties
                .iter()
                .enumerate()
                .min_by_key(|(_, p)| (fit_bps(p.city, p.prop_type), p.id))
                .map(|(i, _)| i)
                .expect("carteira não vazia");

            let victim = self.properties.remove(victim_idx);
            let market_val = property_market_value_cents(
                victim.city,
                victim.scale,
                self.cities[victim.city.index()].price_mult_bps,
                victim.condition,
            );
            let proceeds = forced_auction_net_cents(market_val);
            self.cash_cents += proceeds;
            self.stats.forced_auctions_count += 1;
            self.stats.properties_sold += 1;
            self.last_cycle_events.push(CycleEvent {
                cycle: self.cycle,
                category: EventCategory::Auction,
                city: Some(victim.city),
                prop_id: Some(victim.id),
                amount_cents: proceeds,
                description: format!(
                    "Leilão judicial forçado de {} (deságio -25% + corretagem)",
                    victim.prop_type.scaled_display_name(victim.scale)
                ),
            });
        }

        self.recompute_net_worth(false);
        if self.net_worth_cents < BANKRUPTCY_THRESHOLD_CENTS {
            self.status = GameStatus::Bankrupt;
            self.record_history();
            self.rng_state = rng.state();
            return;
        }

        // 6. Condição de vitória / fechamento da partida (no fim do trimestre).
        if self.mode.is_endless() {
            if self.net_worth_cents >= RUSH_TARGET_NET_WORTH_CENTS {
                self.status = GameStatus::Won;
                self.record_history();
                self.rng_state = rng.state();
                return;
            }
            if self.cycle >= RUSH_MAX_CYCLES {
                self.status = GameStatus::Lost;
                self.record_history();
                self.rng_state = rng.state();
                return;
            }
        } else if self.cycle == TOTAL_CYCLES {
            // Fechamento do Ciclo 40 (imóveis avaliados a 95% do valor de mercado).
            self.recompute_net_worth(true);
            self.status = if self.net_worth_cents >= INITIAL_CASH_CENTS {
                GameStatus::Won
            } else {
                GameStatus::Lost
            };
            self.record_history();
            self.rng_state = rng.state();
            return;
        }

        self.record_history();

        // 7. Liquidez: sorteia propostas espontâneas de compra para cada imóvel (próximo ciclo).
        for idx in 0..self.properties.len() {
            self.properties[idx].pending_offer_price_cents = None;
            let city = self.properties[idx].city;
            let prop_type = self.properties[idx].prop_type;
            let scale = self.properties[idx].scale;
            let condition = self.properties[idx].condition;
            let price_mult = self.cities[city.index()].price_mult_bps;
            let tier = fit_tier(city, prop_type);
            let market_val = property_market_value_cents(city, scale, price_mult, condition);
            let small_exit = is_small_exit_candidate(market_val, self.net_worth_cents);
            if rng.chance_bps(spontaneous_offer_chance_bps(tier, condition, price_mult, small_exit)) {
                let offer = generate_sale_offer_cents(&mut rng, city, scale, price_mult, condition);
                self.properties[idx].pending_offer_price_cents = Some(offer);
            }
        }

        // 8. Preparação do próximo ciclo (expira efeitos, reverte à média, nova previsão).
        for effect in &mut self.active_effects {
            effect.remaining_cycles = effect.remaining_cycles.saturating_sub(1);
        }
        self.active_effects.retain(|e| e.remaining_cycles > 0);

        for city in &mut self.cities {
            city.price_mult_bps = revert_multiplier_to_mean(city.price_mult_bps);
            city.rent_mult_bps = revert_multiplier_to_mean(city.rent_mult_bps);
        }

        self.cycle += 1;
        self.bought_offer_indices.clear();
        self.cycle_start_net_worth_cents = self.net_worth_cents;

        if self.mode.is_endless() || self.cycle <= LAST_FORECAST_CYCLE {
            self.announce_forecast(&mut rng);
        }

        self.recompute_net_worth(false);
        self.rng_state = rng.state();
    }

    fn announce_forecast(&mut self, rng: &mut Rng) {
        let mut weights = [0u32; 10];
        for (i, spec) in FORECAST_SPECS.iter().enumerate() {
            weights[i] = forecast_weight_for_cycle(spec.kind, self.cycle);
        }
        let chosen = rng.pick_weighted_index(&weights);
        let spec = &FORECAST_SPECS[chosen];
        let target_city = pick_forecast_target(rng, spec.kind);
        let rel_idx = rng.next_u64_below(2) as usize;
        let reliability = spec.reliability_pair[rel_idx];
        let delay = rng.range_inclusive_u64(1, 3) as u16;
        let resolve_cycle = if self.mode.is_endless() {
            self.cycle.saturating_add(delay)
        } else {
            self.cycle.saturating_add(delay).min(TOTAL_CYCLES)
        };

        // Precificação parcial ("buy the rumor": 20% do impacto previsto no preço).
        let priced_price_delta_bps = mul_bps(spec.price_delta_bps, RUMOR_PRICING_BPS);
        if priced_price_delta_bps != 0 {
            self.apply_price_delta(target_city, priced_price_delta_bps);
        }

        let id = self.next_forecast_id;
        self.next_forecast_id += 1;
        self.active_forecasts.push(Forecast {
            id,
            kind: spec.kind,
            target_city,
            reliability,
            announced_cycle: self.cycle,
            resolve_cycle,
            priced_price_delta_bps,
        });
    }

    fn resolve_due_forecasts(&mut self, rng: &mut Rng) {
        let mut remaining = Vec::with_capacity(self.active_forecasts.len());
        let due: Vec<Forecast> = std::mem::take(&mut self.active_forecasts)
            .into_iter()
            .filter_map(|f| {
                if f.resolve_cycle == self.cycle {
                    Some(f)
                } else {
                    remaining.push(f);
                    None
                }
            })
            .collect();
        self.active_forecasts = remaining;

        for forecast in due {
            let spec = forecast_spec(forecast.kind);
            let confirmed = rng.chance_bps(forecast.reliability.prob_bps());

            if confirmed {
                self.stats.forecasts_confirmed += 1;
                let rest_price = spec.price_delta_bps - forecast.priced_price_delta_bps;
                if rest_price != 0 {
                    self.apply_price_delta(forecast.target_city, rest_price);
                }

                if spec.effect_duration_cycles > 0 || spec.iptu_duration_cycles > 0 {
                    if spec.iptu_duration_cycles > 0 {
                        self.active_effects.push(ActiveEffect {
                            city: forecast.target_city,
                            label: spec.label.to_string(),
                            rent_delta_bps: 0,
                            iptu_delta_bps: spec.iptu_delta_bps,
                            vacancy_extra_bps: 0,
                            doubles_interest: false,
                            remaining_cycles: spec.iptu_duration_cycles,
                        });
                    }
                    if spec.effect_duration_cycles > 0 {
                        self.active_effects.push(ActiveEffect {
                            city: forecast.target_city,
                            label: spec.label.to_string(),
                            rent_delta_bps: spec.rent_delta_bps,
                            iptu_delta_bps: 0,
                            vacancy_extra_bps: spec.vacancy_extra_bps,
                            doubles_interest: spec.kind == ForecastKind::ApertoMonetario,
                            remaining_cycles: spec.effect_duration_cycles,
                        });
                    }
                } else if spec.rent_delta_bps != 0 {
                    self.apply_rent_delta(forecast.target_city, spec.rent_delta_bps);
                }

                let affected_props = if spec.condition_delta != 0 {
                    self.apply_condition_delta_in_city(forecast.target_city, spec.condition_delta)
                } else {
                    0
                };

                let mut details: Vec<String> = Vec::new();
                if spec.price_delta_bps != 0 {
                    details.push(format!("preço {:+}%", spec.price_delta_bps / 100));
                }
                if spec.rent_delta_bps != 0 {
                    if spec.effect_duration_cycles > 0 {
                        details.push(format!(
                            "aluguel {:+}%/{}t",
                            spec.rent_delta_bps / 100,
                            spec.effect_duration_cycles
                        ));
                    } else {
                        details.push(format!("aluguel {:+}%", spec.rent_delta_bps / 100));
                    }
                }
                if spec.iptu_delta_bps != 0 {
                    details.push(format!(
                        "IPTU {:+}%/{}t",
                        spec.iptu_delta_bps / 100,
                        spec.iptu_duration_cycles
                    ));
                }
                if spec.kind == ForecastKind::ApertoMonetario {
                    details.push(format!(
                        "juros 4,5%/{}t",
                        spec.effect_duration_cycles
                    ));
                }
                if spec.condition_delta != 0 {
                    if affected_props > 0 {
                        details.push(format!(
                            "{:+}% cond. em {} {}",
                            spec.condition_delta,
                            affected_props,
                            if affected_props == 1 { "imóvel" } else { "imóveis" }
                        ));
                    } else {
                        details.push(format!(
                            "{:+}% cond. (nenhum imóvel seu)",
                            spec.condition_delta
                        ));
                    }
                }
                let desc = if details.is_empty() {
                    format!("Confirmado: {}", spec.label)
                } else {
                    format!("Confirmado: {} ({})", spec.label, details.join(", "))
                };

                self.last_cycle_events.push(CycleEvent {
                    cycle: self.cycle,
                    category: EventCategory::Forecast,
                    city: forecast.target_city,
                    prop_id: None,
                    amount_cents: 0,
                    description: desc,
                });
            } else {
                self.stats.forecasts_failed += 1;
                let mut undo = -forecast.priced_price_delta_bps;
                if spec.positive && spec.price_delta_bps != 0 {
                    undo += FAILED_BULLISH_REBOUND_BPS;
                }
                if undo != 0 {
                    self.apply_price_delta(forecast.target_city, undo);
                }
                self.last_cycle_events.push(CycleEvent {
                    cycle: self.cycle,
                    category: EventCategory::Forecast,
                    city: forecast.target_city,
                    prop_id: None,
                    amount_cents: 0,
                    description: format!("Falso alarme: {}", spec.label),
                });
            }
        }
    }

    fn roll_surprise_event(&mut self, rng: &mut Rng) -> Vec<u32> {
        let mut defaulted_ids = Vec::new();
        if !rng.chance_bps(surprise_chance_bps(self.cycle)) {
            return defaulted_ids;
        }

        let mut weights = [0u32; 8];
        for (i, spec) in SURPRISE_SPECS.iter().enumerate() {
            weights[i] = spec.weight;
        }
        let chosen = rng.pick_weighted_index(&weights);
        let spec = &SURPRISE_SPECS[chosen];
        self.stats.surprises_triggered += 1;

        match spec.kind {
            SurpriseKind::FundoEstrangeiro => {
                let city = pick_random_city(rng);
                self.apply_price_delta(Some(city), spec.price_delta_bps);
                self.push_surprise_log(Some(city), 0, spec.label);
            }
            SurpriseKind::EmpresaAncora => {
                let city = pick_random_city(rng);
                self.active_effects.push(ActiveEffect {
                    city: Some(city),
                    label: spec.label.to_string(),
                    rent_delta_bps: spec.rent_delta_bps,
                    iptu_delta_bps: 0,
                    vacancy_extra_bps: spec.vacancy_extra_bps,
                    doubles_interest: false,
                    remaining_cycles: spec.duration_cycles,
                });
                self.push_surprise_log(Some(city), 0, spec.label);
            }
            SurpriseKind::VerbaEmergencia => {
                let city = pick_random_city(rng);
                let affected = self.apply_condition_delta_in_city(Some(city), spec.condition_delta);
                let desc = if affected > 0 {
                    format!(
                        "{} (+{}% cond. em {} {})",
                        spec.label,
                        spec.condition_delta,
                        affected,
                        if affected == 1 { "imóvel" } else { "imóveis" }
                    )
                } else {
                    format!("{} (nenhum imóvel seu)", spec.label)
                };
                self.push_surprise_log(Some(city), 0, &desc);
            }
            SurpriseKind::IncendioFalha => {
                if !self.properties.is_empty() {
                    let idx = rng.next_u64_below(self.properties.len() as u64) as usize;
                    let city = self.properties[idx].city;
                    let prop_id = self.properties[idx].id;
                    let prop = &mut self.properties[idx];
                    prop.condition = apply_condition_delta(prop.condition, spec.condition_delta);
                    let new_cond = prop.condition;
                    self.last_cycle_events.push(CycleEvent {
                        cycle: self.cycle,
                        category: EventCategory::Surprise,
                        city: Some(city),
                        prop_id: Some(prop_id),
                        amount_cents: 0,
                        description: format!(
                            "Surpresa: {} ({}% cond., agora {}%)",
                            spec.label, spec.condition_delta, new_cond
                        ),
                    });
                }
            }
            SurpriseKind::MultaFiscal => {
                let mut fined: Vec<(u32, CityId, i64)> = Vec::new();
                let mut total_fine = 0i64;
                for prop in &self.properties {
                    if prop.condition <= FISCAL_FINE_MAX_CONDITION {
                        let fine = fiscal_fine_cents(prop.city, prop.scale);
                        total_fine += fine;
                        fined.push((prop.id, prop.city, fine));
                    }
                }
                if total_fine > 0 {
                    self.cash_cents -= total_fine;
                    self.stats.total_fines_paid_cents += total_fine;
                    for (pid, pcity, fine) in fined {
                        self.last_cycle_events.push(CycleEvent {
                            cycle: self.cycle,
                            category: EventCategory::Fine,
                            city: Some(pcity),
                            prop_id: Some(pid),
                            amount_cents: -fine,
                            description: "Multa fiscal por condição ≤ 60%".to_string(),
                        });
                    }
                } else {
                    self.push_surprise_log(
                        None,
                        0,
                        "Vistoria fiscal — nenhum imóvel ≤ 60%",
                    );
                }
            }
            SurpriseKind::GreveTransportes => {
                let city = pick_random_city(rng);
                self.active_effects.push(ActiveEffect {
                    city: Some(city),
                    label: spec.label.to_string(),
                    rent_delta_bps: spec.rent_delta_bps,
                    iptu_delta_bps: 0,
                    vacancy_extra_bps: spec.vacancy_extra_bps,
                    doubles_interest: false,
                    remaining_cycles: spec.duration_cycles,
                });
                self.push_surprise_log(Some(city), 0, spec.label);
            }
            SurpriseKind::EnchenteRelampago => {
                let city = CityId::from_index(rng.pick_weighted_index(&FLASH_FLOOD_CITY_WEIGHTS))
                    .expect("cidade válida");
                let affected = self.apply_condition_delta_in_city(Some(city), spec.condition_delta);
                let desc = if affected > 0 {
                    format!(
                        "{} ({}% cond. em {} {})",
                        spec.label,
                        spec.condition_delta,
                        affected,
                        if affected == 1 { "imóvel" } else { "imóveis" }
                    )
                } else {
                    format!("{} (nenhum imóvel seu)", spec.label)
                };
                self.push_surprise_log(Some(city), 0, &desc);
            }
            SurpriseKind::InadimplenciaMassa => {
                for prop in &self.properties {
                    if prop.status == PropertyStatus::Rented
                        && rng.chance_bps(MASS_DEFAULT_PROP_CHANCE_BPS)
                    {
                        defaulted_ids.push(prop.id);
                    }
                }
                self.push_surprise_log(None, 0, spec.label);
            }
        }

        defaulted_ids
    }

    fn push_surprise_log(&mut self, city: Option<CityId>, amount_cents: i64, desc: &str) {
        self.last_cycle_events.push(CycleEvent {
            cycle: self.cycle,
            category: EventCategory::Surprise,
            city,
            prop_id: None,
            amount_cents,
            description: format!("Surpresa: {desc}"),
        });
    }

    fn apply_price_delta(&mut self, target: Option<CityId>, delta_bps: i64) {
        match target {
            Some(city) => {
                let c = &mut self.cities[city.index()];
                c.price_mult_bps = clamp_multiplier_bps(c.price_mult_bps + delta_bps);
            }
            None => {
                for c in &mut self.cities {
                    c.price_mult_bps = clamp_multiplier_bps(c.price_mult_bps + delta_bps);
                }
            }
        }
    }

    fn apply_rent_delta(&mut self, target: Option<CityId>, delta_bps: i64) {
        match target {
            Some(city) => {
                let c = &mut self.cities[city.index()];
                c.rent_mult_bps = clamp_multiplier_bps(c.rent_mult_bps + delta_bps);
            }
            None => {
                for c in &mut self.cities {
                    c.rent_mult_bps = clamp_multiplier_bps(c.rent_mult_bps + delta_bps);
                }
            }
        }
    }

    fn apply_condition_delta_in_city(&mut self, target: Option<CityId>, delta: i16) -> usize {
        let mut affected = 0usize;
        for prop in &mut self.properties {
            if target.is_none() || target == Some(prop.city) {
                prop.condition = apply_condition_delta(prop.condition, delta);
                affected += 1;
            }
        }
        affected
    }

    fn recompute_net_worth(&mut self, liquidating_close: bool) {
        let mut props_total = 0i64;
        for prop in &self.properties {
            let market_val = property_market_value_cents(
                prop.city,
                prop.scale,
                self.cities[prop.city.index()].price_mult_bps,
                prop.condition,
            );
            props_total += if liquidating_close {
                sale_net_proceeds_cents(market_val)
            } else {
                market_val
            };
        }
        self.net_worth_cents = self.cash_cents + props_total - self.debt_cents;
    }

    fn record_history(&mut self) {
        self.history.push(HistoryPoint {
            cycle: self.cycle,
            cash_cents: self.cash_cents,
            debt_cents: self.debt_cents,
            net_worth_cents: self.net_worth_cents,
            property_count: self.properties.len() as u32,
        });
    }
}

fn pick_random_city(rng: &mut Rng) -> CityId {
    CityId::from_index(rng.next_u64_below(CITY_COUNT as u64) as usize).expect("cidade válida")
}

fn pick_forecast_target(rng: &mut Rng, kind: ForecastKind) -> Option<CityId> {
    match kind {
        ForecastKind::NovoCurso => Some(CityId::Universitaria),
        ForecastKind::NovaLinhaMetro => {
            if rng.chance_bps(5_000) {
                Some(CityId::Metropole)
            } else {
                Some(CityId::Suburbio)
            }
        }
        ForecastKind::SafraRecorde => Some(CityId::RuralAgro),
        ForecastKind::AltaTemporada => Some(CityId::Litoral),
        ForecastKind::IncentivoFiscal | ForecastKind::AumentoIptu | ForecastKind::QuedaInfra => {
            Some(pick_random_city(rng))
        }
        ForecastKind::EnchenteSevera => {
            CityId::from_index(rng.pick_weighted_index(&FLOOD_CITY_WEIGHTS))
        }
        ForecastKind::SecaProlongada => Some(CityId::RuralAgro),
        ForecastKind::ApertoMonetario => None,
    }
}

fn apply_condition_delta(condition: u8, delta: i16) -> u8 {
    (condition as i16 + delta).clamp(0, 100) as u8
}

/// Re-simula uma partida completa a partir da seed e do log de ações (anti-cheat no backend).
pub fn replay(seed: u64, mode: GameMode, actions: &[Action]) -> Result<RunSummary, GameError> {
    if actions.len() > mode.max_actions() {
        return Err(GameError::TooManyActions);
    }

    let mut state = GameState::new(seed, mode);
    for &action in actions {
        state.apply_action(action)?;
    }

    if state.status == GameStatus::Active {
        return Err(GameError::MatchNotFinished);
    }

    Ok(state.summary(actions.len()))
}

#[cfg(test)]
mod effects_audit_tests {
    use super::*;
    use crate::constants::{BRL, PropertyScale, PropertyType, Reliability};
    use crate::state::Property;

    #[test]
    fn seca_prolongada_reduz_preco_e_aluguel_de_galpoes_no_rural_agro() {
        let mut state = GameState::new(42, GameMode::Standard);
        state.properties.push(Property {
            id: 1,
            city: CityId::RuralAgro,
            prop_type: PropertyType::ChacaraGalpao,
            scale: PropertyScale::Medium,
            purchase_price_cents: 210_000 * BRL,
            condition: 100,
            status: PropertyStatus::Rented,
            pending_offer_price_cents: None,
            acquired_cycle: 1,
        });

        let rent_before = state.snapshot().properties[0].estimated_rent_cents;
        let price_before = state.cities[CityId::RuralAgro.index()].price_mult_bps;

        // Injeta uma Seca Prolongada prestes a resolver com 100% de certeza via RNG
        state.active_forecasts.clear();
        state.active_forecasts.push(Forecast {
            id: 99,
            kind: ForecastKind::SecaProlongada,
            target_city: Some(CityId::RuralAgro),
            reliability: Reliability::Alert,
            announced_cycle: 1,
            resolve_cycle: state.cycle,
            priced_price_delta_bps: -500,
        });

        // Garante confirmação determinística usando uma seed cujo roll < 8500
        let mut rng = Rng::new(1);
        state.resolve_due_forecasts(&mut rng);
        assert_eq!(state.stats.forecasts_confirmed, 1);

        let snap = state.snapshot();
        let price_after = state.cities[CityId::RuralAgro.index()].price_mult_bps;
        assert_eq!(price_after, price_before - 2_000); // restante dos -25% (-20%)
        assert_eq!(state.city_rent_effect_bps(CityId::RuralAgro), -5_500);
        // Com 1,00x - 0,55x = 0,45x, clampado ao piso 0,50x -> metade do aluguel
        assert_eq!(snap.properties[0].estimated_rent_cents, rent_before / 2);
        assert_eq!(
            snap.cities[CityId::RuralAgro.index()].effective_rent_mult_bps,
            5_000
        );
    }

    #[test]
    fn enchente_severa_danifica_condicao_dos_imoveis_da_cidade_alvo() {
        let mut state = GameState::new(7, GameMode::Standard);
        state.properties.push(Property {
            id: 1,
            city: CityId::Litoral,
            prop_type: PropertyType::FlatVeraneio,
            scale: PropertyScale::Large,
            purchase_price_cents: 800_000 * BRL,
            condition: 90,
            status: PropertyStatus::Rented,
            pending_offer_price_cents: None,
            acquired_cycle: 1,
        });
        state.properties.push(Property {
            id: 2,
            city: CityId::RuralAgro,
            prop_type: PropertyType::ChacaraGalpao,
            scale: PropertyScale::Standard,
            purchase_price_cents: 70_000 * BRL,
            condition: 90,
            status: PropertyStatus::Rented,
            pending_offer_price_cents: None,
            acquired_cycle: 1,
        });

        state.active_forecasts.clear();
        state.active_forecasts.push(Forecast {
            id: 100,
            kind: ForecastKind::EnchenteSevera,
            target_city: Some(CityId::Litoral),
            reliability: Reliability::Alert,
            announced_cycle: 1,
            resolve_cycle: state.cycle,
            priced_price_delta_bps: -200,
        });

        let mut rng = Rng::new(1);
        state.resolve_due_forecasts(&mut rng);
        assert_eq!(state.properties[0].condition, 65); // 90 - 25
        assert_eq!(state.properties[1].condition, 90); // outra cidade intacta
    }

    #[test]
    fn aperto_monetario_cobra_4_5_porcento_e_nao_aumenta_vacancia() {
        let mut state = GameState::new(9, GameMode::Standard);
        state.debt_cents = 100_000 * BRL;
        state.active_forecasts.clear();
        state.active_forecasts.push(Forecast {
            id: 101,
            kind: ForecastKind::ApertoMonetario,
            target_city: None,
            reliability: Reliability::Alert,
            announced_cycle: 1,
            resolve_cycle: state.cycle,
            priced_price_delta_bps: -360,
        });

        let mut rng = Rng::new(1);
        state.resolve_due_forecasts(&mut rng);
        assert!(state.is_credit_tight());
        assert_eq!(state.city_vacancy_extra_bps(CityId::Metropole), 0);
        assert_eq!(loan_interest_cents(state.debt_cents, state.is_credit_tight()), 4_500 * BRL);
    }
}
