use serde::{Deserialize, Serialize};

use crate::constants::{
    BPS_ONE, CITY_COUNT, CityId, FitTier, ForecastKind, INITIAL_CASH_CENTS, PropertyScale, PropertyType, Reliability,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GameMode {
    Standard,
    Daily,
    #[serde(rename = "rush_5m")]
    Rush5m,
}

impl GameMode {
    pub const fn is_endless(self) -> bool {
        matches!(self, Self::Rush5m)
    }

    pub const fn max_actions(self) -> usize {
        match self {
            Self::Standard | Self::Daily => crate::constants::MAX_ACTIONS_PER_MATCH,
            Self::Rush5m => crate::constants::MAX_ACTIONS_RUSH_MATCH,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GameStatus {
    Active,
    Won,
    Lost,
    Bankrupt,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PropertyStatus {
    Rented,
    Vacant,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Action {
    Buy { offer_index: u8 },
    Renovate { prop_id: u32, target_condition: u8 },
    Liquidate { prop_id: u32 },
    RespondOffer { prop_id: u32, accept: bool },
    Borrow { amount_cents: i64 },
    Repay { amount_cents: i64 },
    AdvanceCycle,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CityState {
    pub id: CityId,
    pub price_mult_bps: i64,
    pub rent_mult_bps: i64,
}

impl CityState {
    pub fn initial(id: CityId) -> Self {
        Self {
            id,
            price_mult_bps: BPS_ONE,
            rent_mult_bps: BPS_ONE,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Property {
    pub id: u32,
    pub city: CityId,
    pub prop_type: PropertyType,
    #[serde(default)]
    pub scale: PropertyScale,
    pub purchase_price_cents: i64,
    pub condition: u8,
    pub status: PropertyStatus,
    pub pending_offer_price_cents: Option<i64>,
    pub acquired_cycle: u16,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Forecast {
    pub id: u32,
    pub kind: ForecastKind,
    pub target_city: Option<CityId>, // None = global (5 cidades)
    pub reliability: Reliability,
    pub announced_cycle: u16,
    pub resolve_cycle: u16,
    /// Parte do choque de preço já precificada no anúncio ("buy the rumor").
    pub priced_price_delta_bps: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ActiveEffect {
    pub city: Option<CityId>, // None = global (5 cidades)
    pub label: String,
    pub rent_delta_bps: i64,
    pub iptu_delta_bps: i64,
    /// Somado à vacância (negativo reduz vacância; -10_000 = ocupação garantida).
    pub vacancy_extra_bps: i64,
    pub doubles_interest: bool,
    pub remaining_cycles: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventCategory {
    Forecast,
    Surprise,
    Lawsuit,
    Auction,
    Finance,
    Market,
    Vacancy,
    Fine,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CycleEvent {
    pub cycle: u16,
    pub category: EventCategory,
    pub city: Option<CityId>,
    pub prop_id: Option<u32>,
    pub amount_cents: i64,
    pub description: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MarketOffer {
    pub index: u8,
    pub city: CityId,
    pub prop_type: PropertyType,
    #[serde(default)]
    pub scale: PropertyScale,
    pub fit_tier: FitTier,
    pub fit_bps: i64,
    pub market_value_cents: i64,
    pub spread_bps: i64,
    pub price_cents: i64,
    pub sold: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HistoryPoint {
    pub cycle: u16,
    pub cash_cents: i64,
    pub debt_cents: i64,
    pub net_worth_cents: i64,
    pub property_count: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct RunStats {
    pub total_rent_collected_cents: i64,
    pub total_iptu_paid_cents: i64,
    pub total_renovations_paid_cents: i64,
    pub total_interest_paid_cents: i64,
    pub total_inflation_lost_cents: i64,
    pub total_lawsuits_paid_cents: i64,
    pub total_fines_paid_cents: i64,
    pub lawsuits_count: u32,
    pub forced_auctions_count: u32,
    pub forecasts_confirmed: u32,
    pub forecasts_failed: u32,
    pub surprises_triggered: u32,
    pub properties_bought: u32,
    pub properties_sold: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameState {
    pub seed: u64,
    pub mode: GameMode,
    pub rng_state: u64,
    pub cycle: u16,
    pub status: GameStatus,
    pub cash_cents: i64,
    pub debt_cents: i64,
    pub net_worth_cents: i64,
    #[serde(default = "default_cycle_start_nw")]
    pub cycle_start_net_worth_cents: i64,
    pub next_prop_id: u32,
    pub next_forecast_id: u32,
    pub cities: [CityState; CITY_COUNT],
    pub properties: Vec<Property>,
    pub active_forecasts: Vec<Forecast>,
    pub active_effects: Vec<ActiveEffect>,
    pub bought_offer_indices: Vec<u8>,
    pub last_cycle_events: Vec<CycleEvent>,
    pub history: Vec<HistoryPoint>,
    pub stats: RunStats,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RunSummary {
    pub final_net_worth_cents: i64,
    pub final_cycle: u16,
    pub outcome: GameStatus,
    pub actions_count: usize,
    pub stats: RunStats,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GameError {
    GameNotActive,
    InvalidOfferIndex,
    OfferAlreadyBought,
    InsufficientCash,
    PropertyNotFound,
    InvalidTargetCondition,
    NoPendingOffer,
    InvalidAmount,
    DebtLimitExceeded,
    ExceedsDebt,
    TooManyActions,
    MatchNotFinished,
    ArithmeticOverflow,
}

impl std::fmt::Display for GameError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{self:?}")
    }
}

impl std::error::Error for GameError {}

fn default_cycle_start_nw() -> i64 {
    INITIAL_CASH_CENTS
}
