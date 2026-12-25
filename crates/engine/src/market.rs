use crate::constants::{
    BAD_FIT_SPREAD_MAX_BPS, BAD_FIT_SPREAD_MIN_BPS, CITY_COUNT, CYCLE_1_MIN_IDEAL, CityId,
    FitTier, MARKET_IDEAL_CHANCE_BPS, MARKET_MAX_OFFERS, MARKET_MEDIUM_CHANCE_BPS,
    MARKET_MIN_OFFERS, PRICE_SPREAD_HALF_BPS, PROPERTY_TYPE_COUNT, PropertyType, fit_bps, fit_tier,
};
use crate::prng::{Rng, derive_sub_seed};
use crate::state::{CityState, MarketOffer};
use crate::valuation::{apply_spread_cents, property_market_value_cents};

/// Salt fixo para isolar o gerador do mercado da sequência principal do PRNG.
const MARKET_SALT: u64 = 0x4D4B_5401_9E37_79B9;

/// Gera as ofertas disponíveis no ciclo atual (sem alterar o RNG principal).
pub fn generate_market_offers(
    seed: u64,
    cycle: u16,
    cities: &[CityState; CITY_COUNT],
    bought_indices: &[u8],
) -> Vec<MarketOffer> {
    let mut rng = Rng::new(derive_sub_seed(seed, cycle as u64, MARKET_SALT));

    if cycle == 1 {
        generate_cycle_1_offers(&mut rng, cities, bought_indices)
    } else {
        generate_regular_offers(&mut rng, cities, bought_indices)
    }
}

/// Feirão Inicial (Ciclo 1): 5 ofertas (1 por cidade), garantindo 2 ou 3 ideais.
fn generate_cycle_1_offers(
    rng: &mut Rng,
    cities: &[CityState; CITY_COUNT],
    bought_indices: &[u8],
) -> Vec<MarketOffer> {
    let mut order = [0usize, 1, 2, 3, 4];
    for i in (1..CITY_COUNT).rev() {
        let j = rng.next_u64_below((i + 1) as u64) as usize;
        order.swap(i, j);
    }

    let ideal_count = CYCLE_1_MIN_IDEAL + rng.next_u64_below(2) as usize; // 2 ou 3 ideais
    let mut is_ideal = [false; CITY_COUNT];
    for &city_idx in &order[..ideal_count] {
        is_ideal[city_idx] = true;
    }

    let mut offers = Vec::with_capacity(CITY_COUNT);
    for (idx, city) in CityId::ALL.into_iter().enumerate() {
        let tier = if is_ideal[idx] {
            FitTier::Ideal
        } else if rng.chance_bps(5_714) {
            // Proporção 40 / (40 + 30) = 57,14% médio, 42,86% ruim
            FitTier::Medium
        } else {
            FitTier::Bad
        };
        offers.push(build_offer(
            rng,
            idx as u8,
            city,
            tier,
            cities[city.index()].price_mult_bps,
            bought_indices.contains(&(idx as u8)),
        ));
    }
    offers
}

/// Ciclos 2+: 3 ou 4 ofertas com 30% Ideal, 40% Médio e 30% Ruim.
/// Garante pelo menos 1 imóvel Médio ou Ideal em cada trimestre.
fn generate_regular_offers(
    rng: &mut Rng,
    cities: &[CityState; CITY_COUNT],
    bought_indices: &[u8],
) -> Vec<MarketOffer> {
    let count = rng.range_inclusive_u64(MARKET_MIN_OFFERS as u64, MARKET_MAX_OFFERS as u64) as usize;
    let mut slots = Vec::with_capacity(count);

    for _ in 0..count {
        let city = CityId::from_index(rng.next_u64_below(CITY_COUNT as u64) as usize)
            .expect("índice de cidade válido");
        let roll = rng.next_u64_below(10_000) as i64;
        let tier = if roll < MARKET_IDEAL_CHANCE_BPS {
            FitTier::Ideal
        } else if roll < MARKET_IDEAL_CHANCE_BPS + MARKET_MEDIUM_CHANCE_BPS {
            FitTier::Medium
        } else {
            FitTier::Bad
        };
        slots.push((city, tier));
    }

    if slots.iter().all(|&(_, t)| t == FitTier::Bad) {
        let upgrade_idx = rng.next_u64_below(count as u64) as usize;
        slots[upgrade_idx].1 = if rng.chance_bps(4_286) {
            FitTier::Ideal
        } else {
            FitTier::Medium
        };
    }

    slots
        .into_iter()
        .enumerate()
        .map(|(idx, (city, tier))| {
            build_offer(
                rng,
                idx as u8,
                city,
                tier,
                cities[city.index()].price_mult_bps,
                bought_indices.contains(&(idx as u8)),
            )
        })
        .collect()
}

fn build_offer(
    rng: &mut Rng,
    index: u8,
    city: CityId,
    tier: FitTier,
    price_mult_bps: i64,
    sold: bool,
) -> MarketOffer {
    let prop_type = pick_type_for_tier(rng, city, tier);
    let fit = fit_bps(city, prop_type);
    let market_value_cents = property_market_value_cents(city, price_mult_bps, 100);
    let spread_bps = if tier == FitTier::Bad {
        rng.triangular_bps(BAD_FIT_SPREAD_MIN_BPS, BAD_FIT_SPREAD_MAX_BPS)
    } else {
        rng.triangular_bps(-PRICE_SPREAD_HALF_BPS, PRICE_SPREAD_HALF_BPS)
    };
    let price_cents = apply_spread_cents(market_value_cents, spread_bps);

    MarketOffer {
        index,
        city,
        prop_type,
        fit_tier: tier,
        fit_bps: fit,
        market_value_cents,
        spread_bps,
        price_cents,
        sold,
    }
}

fn pick_type_for_tier(rng: &mut Rng, city: CityId, tier: FitTier) -> PropertyType {
    let mut candidates = [PropertyType::RepublicaStudio; PROPERTY_TYPE_COUNT];
    let mut len = 0usize;
    for pt in PropertyType::ALL {
        if fit_tier(city, pt) == tier {
            candidates[len] = pt;
            len += 1;
        }
    }
    let chosen = rng.next_u64_below(len as u64) as usize;
    candidates[chosen]
}

/// Gera uma proposta espontânea de compra para um imóvel da carteira.
/// Compradores espontâneos oferecem entre -5% e +15% sobre o valor de mercado atual.
pub fn generate_sale_offer_cents(
    rng: &mut Rng,
    city: CityId,
    price_mult_bps: i64,
    condition: u8,
) -> i64 {
    let market_val = property_market_value_cents(city, price_mult_bps, condition);
    let spread = rng.triangular_bps(-500, 1_500);
    apply_spread_cents(market_val, spread)
}
