use crate::constants::{
    BPS_ONE, BROKERAGE_FEE_BPS, CITY_SPECS, CityId, FISCAL_FINE_BPS, FORCED_AUCTION_DISCOUNT_BPS,
    INFLATION_BPS, IPTU_MULT_MAX_BPS, IPTU_MULT_MIN_BPS, LAWSUIT_MAX_CONDITION, LOAN_INTEREST_NORMAL_BPS,
    LOAN_INTEREST_TIGHT_BPS, MAX_DEBT_TO_EQUITY_BPS, MEAN_REVERSION_BPS, MULT_MAX_BPS,
    MULT_MIN_BPS, PropertyType, RENOVATION_COST_PER_PT_BPS, EXEMPLARY_RENT_BONUS_BPS, fit_bps,
};

/// Multiplica um valor em centavos por um fator em basis points (10_000 = 1,00x),
/// promovendo para i128 para evitar overflow.
#[inline]
pub fn mul_bps(amount_cents: i64, bps: i64) -> i64 {
    ((amount_cents as i128 * bps as i128) / BPS_ONE as i128) as i64
}

/// Garante que multiplicadores de preço e aluguel fiquem entre 0,50x e 2,50x.
#[inline]
pub fn clamp_multiplier_bps(bps: i64) -> i64 {
    bps.clamp(MULT_MIN_BPS, MULT_MAX_BPS)
}

/// Garante que o multiplicador de IPTU fique dentro dos limites válidos.
#[inline]
pub fn clamp_iptu_multiplier_bps(bps: i64) -> i64 {
    bps.clamp(IPTU_MULT_MIN_BPS, IPTU_MULT_MAX_BPS)
}

/// Recua o multiplicador em 10% na direção de 1,00x (10_000 bps).
/// Quando o passo arredonda para 0 mas ainda há diferença, anda 1 bp para convergir.
pub fn revert_multiplier_to_mean(mult_bps: i64) -> i64 {
    let diff = mult_bps - BPS_ONE;
    if diff == 0 {
        return BPS_ONE;
    }
    let step = (diff * MEAN_REVERSION_BPS) / BPS_ONE;
    let delta = if step == 0 { diff.signum() } else { step };
    clamp_multiplier_bps(mult_bps - delta)
}

/// Valor real de mercado do imóvel (considerando multiplicador da cidade e desgaste).
pub fn property_market_value_cents(city: CityId, price_mult_bps: i64, condition: u8) -> i64 {
    let spec = &CITY_SPECS[city.index()];
    let macro_value = mul_bps(spec.base_price_cents, clamp_multiplier_bps(price_mult_bps));
    let missing_pts = (100 - condition.min(100)) as i64;
    let cond_discount = mul_bps(spec.base_price_cents, missing_pts * RENOVATION_COST_PER_PT_BPS);
    let land_floor = mul_bps(macro_value, 4_000); // piso de 40% (terreno)
    (macro_value - cond_discount).max(land_floor)
}

/// Aplica um spread (ex.: triangular ±20% ou liquidação centrada em -15%) ao valor real.
pub fn apply_spread_cents(market_value_cents: i64, spread_bps: i64) -> i64 {
    mul_bps(market_value_cents, (BPS_ONE + spread_bps).max(1_000))
}

/// Valor líquido recebido pelo vendedor após descontar 5% de corretagem.
pub fn sale_net_proceeds_cents(gross_sale_cents: i64) -> i64 {
    let fee = mul_bps(gross_sale_cents, BROKERAGE_FEE_BPS);
    gross_sale_cents - fee
}

/// Valor líquido no Leilão Judicial Instantâneo (-25% de deságio + 5% de corretagem).
pub fn forced_auction_net_cents(market_value_cents: i64) -> i64 {
    let auction_gross = mul_bps(market_value_cents, BPS_ONE - FORCED_AUCTION_DISCOUNT_BPS);
    sale_net_proceeds_cents(auction_gross)
}

/// Aluguel bruto do ciclo considerando fit demográfico, multiplicador da cidade e sazonalidade.
pub fn cycle_rent_cents(
    city: CityId,
    prop_type: PropertyType,
    rent_mult_bps: i64,
    seasonal_delta_bps: i64,
) -> i64 {
    let spec = &CITY_SPECS[city.index()];
    let with_fit = mul_bps(spec.base_rent_cents, fit_bps(city, prop_type));
    let effective_mult = clamp_multiplier_bps(rent_mult_bps + seasonal_delta_bps);
    mul_bps(with_fit, effective_mult)
}

/// Bônus de aluguel de +10% (inquilino exemplar).
pub fn exemplary_rent_bonus_cents(rent_cents: i64) -> i64 {
    mul_bps(rent_cents, EXEMPLARY_RENT_BONUS_BPS)
}

/// IPTU cobrado no ciclo para um imóvel.
pub fn cycle_iptu_cents(city: CityId, iptu_mult_bps: i64) -> i64 {
    let spec = &CITY_SPECS[city.index()];
    let base_iptu = mul_bps(spec.base_price_cents, spec.iptu_base_bps);
    mul_bps(base_iptu, clamp_iptu_multiplier_bps(iptu_mult_bps))
}

/// Custo para reformar o imóvel de `current` até `target` (0,35% do preço base por ponto).
pub fn renovation_cost_cents(city: CityId, current: u8, target: u8) -> i64 {
    let from = current.min(100);
    let to = target.min(100);
    if to <= from {
        return 0;
    }
    let spec = &CITY_SPECS[city.index()];
    let points = (to - from) as i64;
    mul_bps(spec.base_price_cents, points * RENOVATION_COST_PER_PT_BPS)
}

/// Probabilidade (em bps) de Ação Judicial por ciclo quando `rented` e `condition <= 50`.
/// Fórmula: 0,05 + 0,70 * ((50 - C) / 50)^2.
pub fn lawsuit_probability_bps(condition: u8) -> i64 {
    if condition > LAWSUIT_MAX_CONDITION {
        return 0;
    }
    let d = (LAWSUIT_MAX_CONDITION - condition) as i128;
    let max_c = LAWSUIT_MAX_CONDITION as i128;
    500 + ((7_000 * d * d) / (max_c * max_c)) as i64
}

/// Valor da indenização judicial em centavos quando `condition <= 50`.
/// Fórmula: Base * (0,20 + 0,30 * ((50 - C) / 50)).
pub fn lawsuit_penalty_cents(city: CityId, condition: u8) -> i64 {
    if condition > LAWSUIT_MAX_CONDITION {
        return 0;
    }
    let spec = &CITY_SPECS[city.index()];
    let d = (LAWSUIT_MAX_CONDITION - condition) as i64;
    let penalty_bps = 2_000 + (3_000 * d) / (LAWSUIT_MAX_CONDITION as i64);
    mul_bps(spec.base_price_cents, penalty_bps)
}

/// Multa fiscal / vistoria (8% do preço base para imóveis com condição <= 60).
pub fn fiscal_fine_cents(city: CityId) -> i64 {
    mul_bps(CITY_SPECS[city.index()].base_price_cents, FISCAL_FINE_BPS)
}

/// Juros do crédito imobiliário no ciclo (2,5% normal, 5,0% em Aperto Monetário).
pub fn loan_interest_cents(debt_cents: i64, credit_tight: bool) -> i64 {
    if debt_cents <= 0 {
        return 0;
    }
    let rate = if credit_tight {
        LOAN_INTEREST_TIGHT_BPS
    } else {
        LOAN_INTEREST_NORMAL_BPS
    };
    mul_bps(debt_cents, rate)
}

/// Erosão da inflação trimestral (1,00%) aplicada apenas sobre caixa positivo parado.
pub fn cash_inflation_loss_cents(cash_cents: i64) -> i64 {
    if cash_cents <= 0 {
        return 0;
    }
    mul_bps(cash_cents, INFLATION_BPS)
}

/// Teto máximo de dívida permitido (60% do patrimônio líquido).
pub fn max_debt_cents(net_worth_cents: i64) -> i64 {
    if net_worth_cents <= 0 {
        return 0;
    }
    mul_bps(net_worth_cents, MAX_DEBT_TO_EQUITY_BPS)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::constants::BRL;

    #[test]
    fn carteira_base_bate_centavos_da_planilha() {
        // Aluguel Ideal com multiplicadores neutros (1,00x) e sem sazonalidade
        assert_eq!(cycle_rent_cents(CityId::Universitaria, PropertyType::RepublicaStudio, BPS_ONE, 0), 227_500);
        assert_eq!(cycle_rent_cents(CityId::Metropole, PropertyType::AptoSala, BPS_ONE, 0), 425_250);
        assert_eq!(cycle_rent_cents(CityId::Suburbio, PropertyType::CasaSobrado, BPS_ONE, 0), 279_500);
        assert_eq!(cycle_rent_cents(CityId::RuralAgro, PropertyType::ChacaraGalpao, BPS_ONE, 0), 189_000);
        assert_eq!(cycle_rent_cents(CityId::Litoral, PropertyType::FlatVeraneio, BPS_ONE, 0), 364_500);

        // IPTU trimestral com multiplicador neutro (1,00x)
        assert_eq!(cycle_iptu_cents(CityId::Universitaria, BPS_ONE), 56_000);
        assert_eq!(cycle_iptu_cents(CityId::Metropole, BPS_ONE), 121_000);
        assert_eq!(cycle_iptu_cents(CityId::Suburbio, BPS_ONE), 58_500);
        assert_eq!(cycle_iptu_cents(CityId::RuralAgro, BPS_ONE), 28_000);
        assert_eq!(cycle_iptu_cents(CityId::Litoral, BPS_ONE), 95_000);

        // Reforma de +30 pts em imóvel de R$ 100k (Litoral) = R$ 10.500
        assert_eq!(renovation_cost_cents(CityId::Litoral, 70, 100), 10_500 * BRL);
    }

    #[test]
    fn risco_juridico_quadratico_exato() {
        assert_eq!(lawsuit_probability_bps(41), 0);
        assert_eq!(lawsuit_probability_bps(40), 500);   // 5,00%
        assert_eq!(lawsuit_probability_bps(30), 937);   // 9,37%
        assert_eq!(lawsuit_probability_bps(20), 2_250); // 22,50%
        assert_eq!(lawsuit_probability_bps(0), 7_500);  // 75,00%

        assert_eq!(lawsuit_penalty_cents(CityId::Litoral, 41), 0);
        assert_eq!(lawsuit_penalty_cents(CityId::Litoral, 40), 20_000 * BRL);
        assert_eq!(lawsuit_penalty_cents(CityId::Litoral, 20), 35_000 * BRL);
        assert_eq!(lawsuit_penalty_cents(CityId::Litoral, 0), 50_000 * BRL);
    }

    #[test]
    fn reversao_a_media_converge_para_10000() {
        let mut m = 15_000;
        for _ in 0..150 {
            m = revert_multiplier_to_mean(m);
        }
        assert_eq!(m, BPS_ONE);

        let mut low = 5_000;
        for _ in 0..150 {
            low = revert_multiplier_to_mean(low);
        }
        assert_eq!(low, BPS_ONE);
    }

    #[test]
    fn leilao_forcado_e_piso_de_condicao() {
        // Imóvel de R$ 100k -> -25% (R$ 75k) -> -5% corretagem = R$ 71.250
        assert_eq!(forced_auction_net_cents(100_000 * BRL), 71_250 * BRL);
        // Com condição 0, desconto seria 35% (R$ 65k), acima do piso de 40% (R$ 40k)
        assert_eq!(property_market_value_cents(CityId::Litoral, BPS_ONE, 0), 65_000 * BRL);
    }

    #[test]
    fn inflacao_trimestral_incide_apenas_sobre_caixa_positivo() {
        assert_eq!(cash_inflation_loss_cents(0), 0);
        assert_eq!(cash_inflation_loss_cents(-50_000 * BRL), 0);
        assert_eq!(cash_inflation_loss_cents(500_000 * BRL), 5_000 * BRL);
    }
}
