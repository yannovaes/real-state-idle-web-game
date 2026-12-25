use serde::Serialize;

use crate::ENGINE_VERSION;
use crate::constants::{
    CityId, FitTier, ForecastKind, PropertyScale, PropertyType, Reliability, Season, INITIAL_CASH_CENTS, RUSH_TARGET_NET_WORTH_CENTS, TOTAL_CYCLES, fit_bps,
    fit_tier, forecast_spec, is_small_exit_candidate, spontaneous_offer_chance_bps, season_for_cycle, seasonal_rent_delta_bps,
};
use crate::state::{
    ActiveEffect, CycleEvent, GameMode, GameState, GameStatus, HistoryPoint, MarketOffer,
    PropertyStatus, RunStats,
};
use crate::valuation::{
    clamp_multiplier_bps, cycle_iptu_cents, cycle_rent_cents, forced_auction_net_cents, lawsuit_penalty_cents,
    lawsuit_probability_bps, renovation_cost_cents,
};

#[derive(Debug, Clone, Serialize)]
pub struct CityView {
    pub id: CityId,
    pub name: &'static str,
    pub base_price_cents: i64,
    pub base_rent_cents: i64,
    pub price_mult_bps: i64,
    pub rent_mult_bps: i64,
    pub effective_rent_mult_bps: i64,
    pub iptu_mult_bps: i64,
    pub seasonal_rent_delta_bps: i64,
    pub vacancy_extra_bps: i64,
    pub wear_per_cycle: u8,
    pub estimated_iptu_cents: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct PropertyView {
    pub id: u32,
    pub city: CityId,
    pub prop_type: PropertyType,
    pub scale: PropertyScale,
    pub fit_tier: FitTier,
    pub fit_bps: i64,
    pub purchase_price_cents: i64,
    pub market_value_cents: i64,
    pub condition: u8,
    pub status: PropertyStatus,
    pub pending_offer_price_cents: Option<i64>,
    pub acquired_cycle: u16,
    pub renovate_to_100_cost_cents: i64,
    pub lawsuit_prob_bps: i64,
    pub lawsuit_penalty_cents: i64,
    pub estimated_rent_cents: i64,
    pub estimated_iptu_cents: i64,
    pub offer_chance_bps: i64,
    pub small_exit_bonus: bool,
    pub liquidate_net_cents: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ForecastView {
    pub id: u32,
    pub kind: ForecastKind,
    pub label: &'static str,
    pub positive: bool,
    pub target_city: Option<CityId>,
    pub reliability: Reliability,
    pub prob_bps: i64,
    pub announced_cycle: u16,
    pub resolve_cycle: u16,
}

#[derive(Debug, Clone, Serialize)]
pub struct GameSnapshot {
    pub engine_version: u32,
    pub seed_hex: String,
    pub mode: GameMode,
    pub cycle: u16,
    pub total_cycles: u16,
    pub target_net_worth_cents: i64,
    pub season: Season,
    pub status: GameStatus,
    pub cash_cents: i64,
    pub debt_cents: i64,
    pub net_worth_cents: i64,
    pub max_allowed_debt_cents: i64,
    pub credit_tight: bool,
    pub cities: Vec<CityView>,
    pub offers: Vec<MarketOffer>,
    pub properties: Vec<PropertyView>,
    pub active_forecasts: Vec<ForecastView>,
    pub active_effects: Vec<ActiveEffect>,
    pub last_cycle_events: Vec<CycleEvent>,
    pub history: Vec<HistoryPoint>,
    pub stats: RunStats,
}

impl GameState {
    pub fn snapshot(&self) -> GameSnapshot {
        let cities = self
            .cities
            .iter()
            .map(|c| {
                let spec = c.id.spec();
                let seasonal = seasonal_rent_delta_bps(c.id, self.cycle);
                let eff_rent = clamp_multiplier_bps(
                    c.rent_mult_bps + self.city_rent_effect_bps(c.id) + seasonal,
                );
                CityView {
                    id: c.id,
                    name: spec.name,
                    base_price_cents: spec.base_price_cents,
                    base_rent_cents: spec.base_rent_cents,
                    price_mult_bps: c.price_mult_bps,
                    rent_mult_bps: c.rent_mult_bps,
                    effective_rent_mult_bps: eff_rent,
                    iptu_mult_bps: self.city_iptu_mult_bps(c.id),
                    seasonal_rent_delta_bps: seasonal,
                    vacancy_extra_bps: self.city_vacancy_extra_bps(c.id),
                    wear_per_cycle: spec.wear_per_cycle,
                    estimated_iptu_cents: cycle_iptu_cents(c.id, PropertyScale::Standard, self.city_iptu_mult_bps(c.id)),
                }
            })
            .collect();

        let properties = self
            .properties
            .iter()
            .map(|p| {
                let tier = fit_tier(p.city, p.prop_type);
                let rent_mult = clamp_multiplier_bps(
                    self.cities[p.city.index()].rent_mult_bps + self.city_rent_effect_bps(p.city),
                );
                let seasonal = seasonal_rent_delta_bps(p.city, self.cycle);
                let market_val = self.property_market_value(p);
                let small_exit = is_small_exit_candidate(market_val, self.net_worth_cents);
                PropertyView {
                    id: p.id,
                    city: p.city,
                    prop_type: p.prop_type,
                    scale: p.scale,
                    fit_tier: tier,
                    fit_bps: fit_bps(p.city, p.prop_type),
                    purchase_price_cents: p.purchase_price_cents,
                    market_value_cents: market_val,
                    condition: p.condition,
                    status: p.status,
                    pending_offer_price_cents: p.pending_offer_price_cents,
                    acquired_cycle: p.acquired_cycle,
                    renovate_to_100_cost_cents: renovation_cost_cents(p.city, p.scale, p.condition, 100),
                    lawsuit_prob_bps: if p.status == PropertyStatus::Rented {
                        lawsuit_probability_bps(p.condition)
                    } else {
                        0
                    },
                    lawsuit_penalty_cents: lawsuit_penalty_cents(p.city, p.scale, p.condition),
                    estimated_rent_cents: cycle_rent_cents(p.city, p.prop_type, p.scale, rent_mult, seasonal),
                    estimated_iptu_cents: cycle_iptu_cents(
                        p.city,
                        p.scale,
                        self.city_iptu_mult_bps(p.city),
                    ),
                    offer_chance_bps: spontaneous_offer_chance_bps(
                        tier,
                        p.condition,
                        self.cities[p.city.index()].price_mult_bps,
                        small_exit,
                    ),
                    small_exit_bonus: small_exit,
                    liquidate_net_cents: forced_auction_net_cents(market_val),
                }
            })
            .collect();

        let active_forecasts = self
            .active_forecasts
            .iter()
            .map(|f| {
                let spec = forecast_spec(f.kind);
                ForecastView {
                    id: f.id,
                    kind: f.kind,
                    label: spec.label,
                    positive: spec.positive,
                    target_city: f.target_city,
                    reliability: f.reliability,
                    prob_bps: f.reliability.prob_bps(),
                    announced_cycle: f.announced_cycle,
                    resolve_cycle: f.resolve_cycle,
                }
            })
            .collect();

        GameSnapshot {
            engine_version: ENGINE_VERSION,
            seed_hex: format!("{:016x}", self.seed),
            mode: self.mode,
            cycle: self.cycle,
            total_cycles: if self.mode.is_endless() { 0 } else { TOTAL_CYCLES },
            target_net_worth_cents: if self.mode.is_endless() {
                RUSH_TARGET_NET_WORTH_CENTS
            } else {
                INITIAL_CASH_CENTS
            },
            season: season_for_cycle(self.cycle),
            status: self.status,
            cash_cents: self.cash_cents,
            debt_cents: self.debt_cents,
            net_worth_cents: self.net_worth_cents,
            max_allowed_debt_cents: self.max_allowed_debt(),
            credit_tight: self.is_credit_tight(),
            cities,
            offers: self.current_offers(),
            properties,
            active_forecasts,
            active_effects: self.active_effects.clone(),
            last_cycle_events: self.last_cycle_events.clone(),
            history: self.history.clone(),
            stats: self.stats.clone(),
        }
    }
}
