use crate::constants::{
    BAD_FIT_SPREAD_MAX_BPS, BAD_FIT_SPREAD_MIN_BPS, BRL, CITY_COUNT, CYCLE_1_MIN_IDEAL, CityId,
    FitTier, LARGE_SCALE_UNLOCK_NW_CENTS, MARKET_IDEAL_CHANCE_BPS, MARKET_MAX_OFFERS,
    MARKET_MEDIUM_CHANCE_BPS, MARKET_MIN_OFFERS, MEDIUM_SCALE_UNLOCK_NW_CENTS,
    PRICE_SPREAD_HALF_BPS, PROPERTY_TYPE_COUNT, PropertyScale, PropertyType, fit_bps, fit_tier,
};
use crate::prng::{Rng, derive_sub_seed};
use crate::state::{CityState, MarketOffer};
use crate::valuation::{apply_spread_cents, property_market_value_cents};

/// Salt fixo para isolar o gerador do mercado da sequência principal do PRNG.
const MARKET_SALT: u64 = 0x4D4B_5401_9E37_79B9;

/// Gera as ofertas disponíveis no ciclo atual (sem alterar o RNG principal).
/// Usa o patrimônio do início do ciclo para garantir estabilidade determinística das ofertas.
pub fn generate_market_offers(
    seed: u64,
    cycle: u16,
    cities: &[CityState; CITY_COUNT],
    bought_indices: &[u8],
    reference_net_worth_cents: i64,
) -> Vec<MarketOffer> {
    let mut rng = Rng::new(derive_sub_seed(seed, cycle as u64, MARKET_SALT));

    if cycle == 1 {
        generate_cycle_1_offers(&mut rng, cities, bought_indices)
    } else {
        generate_regular_offers(&mut rng, cities, bought_indices, reference_net_worth_cents)
    }
}

/// Feirão Inicial (Ciclo 1): 5 ofertas Padrão (1x), 1 por cidade, garantindo 2 ou 3 ideais.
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
            FitTier::Medium
        } else {
            FitTier::Bad
        };
        offers.push(build_offer(
            rng,
            idx as u8,
            city,
            tier,
            PropertyScale::Standard,
            cities[city.index()].price_mult_bps,
            bought_indices.contains(&(idx as u8)),
        ));
    }
    offers
}

/// Curva suave de portes conforme o patrimônio líquido (funciona nos dois modos):
/// - < R$ 650k:        100% Padrão (1x)
/// - R$ 650k – R$ 1,1M: 60% Padrão, 40% Médio (3x)
/// - R$ 1,1M – R$ 1,5M: 35% Padrão, 65% Médio
/// - R$ 1,5M – R$ 2,0M: 20% Padrão, 50% Médio, 30% Grande (8x)
/// - R$ 2,0M – R$ 3,2M:  0% Padrão, 45% Médio, 55% Grande
/// - >= R$ 3,2M:         0% Padrão, 30% Médio, 70% Grande (3x aparece até o fim)
fn roll_offer_scale(rng: &mut Rng, nw: i64) -> PropertyScale {
    let (std_bps, med_bps) = if nw < MEDIUM_SCALE_UNLOCK_NW_CENTS {
        (10_000, 0)
    } else if nw < 1_100_000 * BRL {
        (6_000, 4_000)
    } else if nw < LARGE_SCALE_UNLOCK_NW_CENTS {
        (3_500, 6_500)
    } else if nw < 2_000_000 * BRL {
        (2_000, 5_000)
    } else if nw < 3_200_000 * BRL {
        (0, 4_500)
    } else {
        (0, 3_000)
    };

    let roll = rng.next_u64_below(10_000) as i64;
    if roll < std_bps {
        PropertyScale::Standard
    } else if roll < std_bps + med_bps {
        PropertyScale::Medium
    } else {
        PropertyScale::Large
    }
}

/// Ciclos 2+: 3 ou 4 ofertas com 30% Ideal, 40% Médio e 30% Ruim.
/// Garante pelo menos 1 imóvel Médio ou Ideal e respeita a curva de portes.
fn generate_regular_offers(
    rng: &mut Rng,
    cities: &[CityState; CITY_COUNT],
    bought_indices: &[u8],
    reference_net_worth_cents: i64,
) -> Vec<MarketOffer> {
    let count =
        rng.range_inclusive_u64(MARKET_MIN_OFFERS as u64, MARKET_MAX_OFFERS as u64) as usize;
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
        let scale = roll_offer_scale(rng, reference_net_worth_cents);
        slots.push((city, tier, scale));
    }

    // Garante pelo menos 1 oferta Médio ou Ideal
    if slots.iter().all(|&(_, t, _)| t == FitTier::Bad) {
        let upgrade_idx = rng.next_u64_below(count as u64) as usize;
        slots[upgrade_idx].1 = if rng.chance_bps(4_286) {
            FitTier::Ideal
        } else {
            FitTier::Medium
        };
    }

    // Garantias suaves de porte na vitrine
    if reference_net_worth_cents >= 750_000 * BRL
        && reference_net_worth_cents < 1_700_000 * BRL
        && slots.iter().all(|&(_, _, sc)| sc == PropertyScale::Standard)
    {
        let idx = rng.next_u64_below(count as u64) as usize;
        slots[idx].2 = PropertyScale::Medium;
    } else if reference_net_worth_cents >= 1_700_000 * BRL {
        if !slots.iter().any(|&(_, _, sc)| sc == PropertyScale::Large) {
            let idx = rng.next_u64_below(count as u64) as usize;
            slots[idx].2 = PropertyScale::Large;
        }
        // A partir de 2M, garante também pelo menos 1 imóvel 3x até o fim do jogo
        if reference_net_worth_cents >= 2_000_000 * BRL
            && !slots.iter().any(|&(_, _, sc)| sc == PropertyScale::Medium)
        {
            let first_large = slots.iter().position(|&(_, _, sc)| sc == PropertyScale::Large);
            let idx = (0..count)
                .find(|&i| Some(i) != first_large)
                .unwrap_or(0);
            slots[idx].2 = PropertyScale::Medium;
        }
    }

    slots
        .into_iter()
        .enumerate()
        .map(|(idx, (city, tier, scale))| {
            build_offer(
                rng,
                idx as u8,
                city,
                tier,
                scale,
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
    scale: PropertyScale,
    price_mult_bps: i64,
    sold: bool,
) -> MarketOffer {
    let prop_type = pick_type_for_tier(rng, city, tier);
    let fit = fit_bps(city, prop_type);
    let market_value_cents = property_market_value_cents(city, scale, price_mult_bps, 100);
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
        scale,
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
    scale: PropertyScale,
    price_mult_bps: i64,
    condition: u8,
) -> i64 {
    let market_val = property_market_value_cents(city, scale, price_mult_bps, condition);
    let spread = rng.triangular_bps(-500, 1_500);
    apply_spread_cents(market_val, spread)
}
