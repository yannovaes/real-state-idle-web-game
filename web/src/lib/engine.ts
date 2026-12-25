import init, { engine_version, WasmGame } from '../wasm/engine_wasm';

export type GameMode = 'standard' | 'daily' | 'rush_5m';
export type GameStatus = 'active' | 'won' | 'lost' | 'bankrupt';
export type Season = 'summer' | 'autumn' | 'winter' | 'spring';
export type CityId = 'universitaria' | 'metropole' | 'suburbio' | 'rural_agro' | 'litoral';
export type PropertyType =
  | 'republica_studio'
  | 'apto_sala'
  | 'casa_sobrado'
  | 'chacara_galpao'
  | 'flat_veraneio';
export type PropertyScale = 'standard' | 'medium' | 'large';
export type FitTier = 'ideal' | 'medium' | 'bad';
export type PropertyStatus = 'rented' | 'vacant';
export type Reliability = 'rumor' | 'trend' | 'alert';

export type Action =
  | { type: 'buy'; offer_index: number }
  | { type: 'renovate'; prop_id: number; target_condition: number }
  | { type: 'liquidate'; prop_id: number }
  | { type: 'respond_offer'; prop_id: number; accept: boolean }
  | { type: 'borrow'; amount_cents: number }
  | { type: 'repay'; amount_cents: number }
  | { type: 'advance_cycle' };

export interface CityView {
  id: CityId;
  name: string;
  base_price_cents: number;
  base_rent_cents: number;
  price_mult_bps: number;
  rent_mult_bps: number;
  effective_rent_mult_bps: number;
  iptu_mult_bps: number;
  seasonal_rent_delta_bps: number;
  vacancy_extra_bps: number;
  wear_per_cycle: number;
  estimated_iptu_cents: number;
}

export interface MarketOffer {
  index: number;
  city: CityId;
  prop_type: PropertyType;
  scale: PropertyScale;
  fit_tier: FitTier;
  fit_bps: number;
  market_value_cents: number;
  spread_bps: number;
  price_cents: number;
  sold: boolean;
}

export interface PropertyView {
  id: number;
  city: CityId;
  prop_type: PropertyType;
  scale: PropertyScale;
  fit_tier: FitTier;
  fit_bps: number;
  purchase_price_cents: number;
  market_value_cents: number;
  condition: number;
  status: PropertyStatus;
  pending_offer_price_cents: number | null;
  acquired_cycle: number;
  renovate_to_100_cost_cents: number;
  lawsuit_prob_bps: number;
  lawsuit_penalty_cents: number;
  estimated_rent_cents: number;
  estimated_iptu_cents: number;
  offer_chance_bps: number;
  small_exit_bonus: boolean;
  liquidate_net_cents: number;
}

export interface ForecastView {
  id: number;
  kind: string;
  label: string;
  positive: boolean;
  target_city: CityId | null;
  reliability: Reliability;
  prob_bps: number;
  announced_cycle: number;
  resolve_cycle: number;
}

export interface ActiveEffect {
  city: CityId | null;
  label: string;
  rent_delta_bps: number;
  iptu_delta_bps: number;
  vacancy_extra_bps: number;
  doubles_interest: boolean;
  remaining_cycles: number;
}

export interface CycleEvent {
  cycle: number;
  category: 'forecast' | 'surprise' | 'lawsuit' | 'auction' | 'finance' | 'market' | 'vacancy' | 'fine';
  city: CityId | null;
  prop_id?: number | null;
  amount_cents: number;
  description: string;
}

export interface HistoryPoint {
  cycle: number;
  cash_cents: number;
  debt_cents: number;
  net_worth_cents: number;
  property_count: number;
}

export interface RunStats {
  total_rent_collected_cents: number;
  total_iptu_paid_cents: number;
  total_renovations_paid_cents: number;
  total_interest_paid_cents: number;
  total_inflation_lost_cents: number;
  total_lawsuits_paid_cents: number;
  total_fines_paid_cents: number;
  lawsuits_count: number;
  forced_auctions_count: number;
  forecasts_confirmed: number;
  forecasts_failed: number;
  surprises_triggered: number;
  properties_bought: number;
  properties_sold: number;
}

export interface GameSnapshot {
  engine_version: number;
  seed_hex: string;
  mode: GameMode;
  cycle: number;
  total_cycles: number;
  target_net_worth_cents?: number;
  season: Season;
  status: GameStatus;
  cash_cents: number;
  debt_cents: number;
  net_worth_cents: number;
  max_allowed_debt_cents: number;
  credit_tight: boolean;
  cities: CityView[];
  offers: MarketOffer[];
  properties: PropertyView[];
  active_forecasts: ForecastView[];
  active_effects: ActiveEffect[];
  last_cycle_events: CycleEvent[];
  history: HistoryPoint[];
  stats: RunStats;
}

let initPromise: Promise<void> | null = null;

export function initEngine(): Promise<void> {
  if (!initPromise) {
    initPromise = init().then(() => undefined);
  }
  return initPromise;
}

export function getEngineVersion(): number {
  return engine_version();
}

export class GameSession {
  private inner: WasmGame;

  private constructor(inner: WasmGame) {
    this.inner = inner;
  }

  static create(seedHex: string, mode: GameMode): GameSession {
    return new GameSession(new WasmGame(seedHex, mode));
  }

  static fromLog(seedHex: string, mode: GameMode, actions: Action[]): GameSession {
    return new GameSession(WasmGame.from_log(seedHex, mode, JSON.stringify(actions)));
  }

  apply(action: Action): GameSnapshot {
    return JSON.parse(this.inner.apply_action_json(JSON.stringify(action))) as GameSnapshot;
  }

  snapshot(): GameSnapshot {
    return JSON.parse(this.inner.snapshot_json()) as GameSnapshot;
  }

  actions(): Action[] {
    return JSON.parse(this.inner.actions_json()) as Action[];
  }

  free(): void {
    this.inner.free();
  }
}
