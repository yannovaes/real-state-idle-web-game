use serde::{Deserialize, Serialize};

// ---------------------------------------------------------------------------
// Escalas base (zero float na engine)
// ---------------------------------------------------------------------------
pub const BPS_ONE: i64 = 10_000; // 100,00%
pub const CENT: i64 = 1;
pub const BRL: i64 = 100 * CENT;

// ---------------------------------------------------------------------------
// Regras globais da partida
// ---------------------------------------------------------------------------
pub const TOTAL_CYCLES: u16 = 40;
pub const LAST_FORECAST_CYCLE: u16 = 38;
pub const INITIAL_CASH_CENTS: i64 = 500_000 * BRL;
pub const BANKRUPTCY_THRESHOLD_CENTS: i64 = 300_000 * BRL;
pub const RUSH_TARGET_NET_WORTH_CENTS: i64 = 5_000_000 * BRL;
pub const RUSH_MAX_CYCLES: u16 = 1_000;
pub const INFLATION_BPS: i64 = 100; // 1,00%/trimestre sobre caixa positivo parado

// Custos operacionais e crédito
pub const RENOVATION_COST_PER_PT_BPS: i64 = 35; // 0,35% do preço base por ponto
pub const BROKERAGE_FEE_BPS: i64 = 500; // 5% na venda
pub const FORCED_AUCTION_DISCOUNT_BPS: i64 = 2_500; // -25% + 5% corretagem
pub const MAX_DEBT_TO_EQUITY_BPS: i64 = 6_000; // até 50% do patrimônio líquido
pub const LOAN_INTEREST_NORMAL_BPS: i64 = 140; // 2,5%/ciclo
pub const LOAN_INTEREST_TIGHT_BPS: i64 = 280; // 5,0%/ciclo em aperto monetário

// Multiplicadores e reversão à média
pub const MULT_MIN_BPS: i64 = 5_000; // 0,50x
pub const MULT_MAX_BPS: i64 = 25_000; // 2,50x
pub const IPTU_MULT_MIN_BPS: i64 = 5_000; // 0,50x
pub const IPTU_MULT_MAX_BPS: i64 = 25_000; // 2,50x
pub const MEAN_REVERSION_BPS: i64 = 1_000; // recua 10% por ciclo na direção de 1,00x
pub const RUMOR_PRICING_BPS: i64 = 2_000; // 20% precificado no anúncio da previsão

// Mercado e liquidez
pub const CYCLE_1_OFFER_COUNT: usize = 5;
pub const CYCLE_1_MIN_IDEAL: usize = 2;
pub const MARKET_MIN_OFFERS: usize = 3;
pub const MARKET_MAX_OFFERS: usize = 4;
pub const MARKET_IDEAL_CHANCE_BPS: i64 = 3_000; // 30% ideal
pub const MARKET_MEDIUM_CHANCE_BPS: i64 = 4_000; // 40% médio (30% ruim)
pub const PRICE_SPREAD_HALF_BPS: i64 = 2_000; // ±20% triangular
pub const BAD_FIT_SPREAD_MIN_BPS: i64 = -2_500; // -25% (pechincha tática p/ Fit Ruim)
pub const BAD_FIT_SPREAD_MAX_BPS: i64 = 1_000; // +10%

// Portes de imóvel e giro de carteira
pub const MEDIUM_SCALE_UNLOCK_NW_CENTS: i64 = 650_000 * BRL;
pub const LARGE_SCALE_UNLOCK_NW_CENTS: i64 = 1_500_000 * BRL;
pub const SMALL_EXIT_NW_SHARE_DIVISOR: i64 = 20; // < 5% do patrimônio líquido
pub const SMALL_EXIT_OFFER_BONUS_BPS: i64 = 1_500; // +15% chance de proposta espontânea
pub const FIRE_SALE_MIN_DELTA_BPS: i64 = -3_500; // -35%
pub const FIRE_SALE_MAX_DELTA_BPS: i64 = 500; // +5% (centro em -15%)

// Rotina de inquilino e eventos especiais
pub const TENANT_LEAVE_CHANCE_BPS: i64 = 1_000; // 10%/ciclo
pub const EXEMPLARY_TENANT_CHANCE_BPS: i64 = 300; // 3%/ciclo (rented e C >= 85)
pub const EXEMPLARY_MIN_CONDITION: u8 = 85;
pub const EXEMPLARY_COND_BONUS: u8 = 5;
pub const EXEMPLARY_RENT_BONUS_BPS: i64 = 1_000; // +10% no aluguel do ciclo
pub const LAWSUIT_MAX_CONDITION: u8 = 40;
pub const FISCAL_FINE_MAX_CONDITION: u8 = 60;
pub const FISCAL_FINE_BPS: i64 = 800; // 8% do preço base
pub const MASS_DEFAULT_PROP_CHANCE_BPS: i64 = 2_000; // 20% por imóvel
pub const SURPRISE_CHANCE_BASE_BPS: i64 = 2_200; // 22%/ciclo
pub const SURPRISE_CHANCE_LATE_BPS: i64 = 3_000; // 30% nos ciclos 36..=40
pub const SURPRISE_LATE_START_CYCLE: u16 = 36;

// Limites anti-DoS no replay
pub const MAX_ACTIONS_PER_MATCH: usize = 400;
pub const MAX_ACTIONS_RUSH_MATCH: usize = 4_000;

// ---------------------------------------------------------------------------
// Cidades e Tipos de Imóveis (ordem fixa [T; 5], sem HashMap)
// ---------------------------------------------------------------------------
pub const CITY_COUNT: usize = 5;
pub const PROPERTY_TYPE_COUNT: usize = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CityId {
    Universitaria = 0,
    Metropole = 1,
    Suburbio = 2,
    RuralAgro = 3,
    Litoral = 4,
}

impl CityId {
    pub const ALL: [CityId; CITY_COUNT] = [
        CityId::Universitaria,
        CityId::Metropole,
        CityId::Suburbio,
        CityId::RuralAgro,
        CityId::Litoral,
    ];

    pub const fn index(self) -> usize {
        self as usize
    }

    pub const fn from_index(idx: usize) -> Option<CityId> {
        match idx {
            0 => Some(CityId::Universitaria),
            1 => Some(CityId::Metropole),
            2 => Some(CityId::Suburbio),
            3 => Some(CityId::RuralAgro),
            4 => Some(CityId::Litoral),
            _ => None,
        }
    }

    pub const fn spec(self) -> &'static CitySpec {
        &CITY_SPECS[self.index()]
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PropertyType {
    RepublicaStudio = 0,
    AptoSala = 1,
    CasaSobrado = 2,
    ChacaraGalpao = 3,
    FlatVeraneio = 4,
}

impl PropertyType {
    pub const ALL: [PropertyType; PROPERTY_TYPE_COUNT] = [
        PropertyType::RepublicaStudio,
        PropertyType::AptoSala,
        PropertyType::CasaSobrado,
        PropertyType::ChacaraGalpao,
        PropertyType::FlatVeraneio,
    ];

    pub const fn index(self) -> usize {
        self as usize
    }

    pub const fn display_name(self) -> &'static str {
        match self {
            PropertyType::RepublicaStudio => "República / Studio",
            PropertyType::AptoSala => "Apto / Sala",
            PropertyType::CasaSobrado => "Casa / Sobrado",
            PropertyType::ChacaraGalpao => "Chácara / Galpão",
            PropertyType::FlatVeraneio => "Flat / Veraneio",
        }
    }

    pub const fn scaled_display_name(self, scale: PropertyScale) -> &'static str {
        match (self, scale) {
            (PropertyType::RepublicaStudio, PropertyScale::Standard) => "República / Studio",
            (PropertyType::RepublicaStudio, PropertyScale::Medium) => "Residencial Estudantil",
            (PropertyType::RepublicaStudio, PropertyScale::Large) => "Prédio Universitário",

            (PropertyType::AptoSala, PropertyScale::Standard) => "Apto / Sala",
            (PropertyType::AptoSala, PropertyScale::Medium) => "Andar Corporativo",
            (PropertyType::AptoSala, PropertyScale::Large) => "Torre Comercial",

            (PropertyType::CasaSobrado, PropertyScale::Standard) => "Casa / Sobrado",
            (PropertyType::CasaSobrado, PropertyScale::Medium) => "Condomínio de Casas",
            (PropertyType::CasaSobrado, PropertyScale::Large) => "Loteamento Residencial",

            (PropertyType::ChacaraGalpao, PropertyScale::Standard) => "Chácara / Galpão",
            (PropertyType::ChacaraGalpao, PropertyScale::Medium) => "Fazenda / Galpão Log.",
            (PropertyType::ChacaraGalpao, PropertyScale::Large) => "Complexo Agro",

            (PropertyType::FlatVeraneio, PropertyScale::Standard) => "Flat / Veraneio",
            (PropertyType::FlatVeraneio, PropertyScale::Medium) => "Pousada / Aparthotel",
            (PropertyType::FlatVeraneio, PropertyScale::Large) => "Resort Boutique",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PropertyScale {
    #[default]
    Standard = 0, // 1x
    Medium = 1,   // 3x
    Large = 2,    // 8x
}

impl PropertyScale {
    pub const fn multiplier(self) -> i64 {
        match self {
            PropertyScale::Standard => 1,
            PropertyScale::Medium => 3,
            PropertyScale::Large => 8,
        }
    }

    /// Bônus de aluguel por economia de escala (bps).
    pub const fn rent_bonus_bps(self) -> i64 {
        match self {
            PropertyScale::Standard => 0,
            PropertyScale::Medium => 600,  // +6%
            PropertyScale::Large => 1_200, // +12%
        }
    }

    /// Desconto no custo de reforma por economia de escala (bps).
    pub const fn reno_discount_bps(self) -> i64 {
        match self {
            PropertyScale::Standard => 0,
            PropertyScale::Medium => 1_000, // -10%
            PropertyScale::Large => 2_000,  // -20%
        }
    }

    /// Chance base trimestral de perder o inquilino (bps).
    pub const fn tenant_leave_chance_bps(self) -> i64 {
        match self {
            PropertyScale::Standard => TENANT_LEAVE_CHANCE_BPS, // 10%
            PropertyScale::Medium => 800,                       // 8%
            PropertyScale::Large => 600,                        // 6%
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct CitySpec {
    pub id: CityId,
    pub name: &'static str,
    pub ideal_type: PropertyType,
    pub base_price_cents: i64,
    pub base_rent_cents: i64,
    pub iptu_base_bps: i64,
    pub wear_per_cycle: u8,
}

pub const CITY_SPECS: [CitySpec; CITY_COUNT] = [
    CitySpec {
        id: CityId::Universitaria,
        name: "Universitária",
        ideal_type: PropertyType::RepublicaStudio,
        base_price_cents: 80_000 * BRL,
        base_rent_cents: 1_750 * BRL,
        iptu_base_bps: 70, // 0,70%
        wear_per_cycle: 2,
    },
    CitySpec {
        id: CityId::Metropole,
        name: "Metrópole",
        ideal_type: PropertyType::AptoSala,
        base_price_cents: 110_000 * BRL,
        base_rent_cents: 3_150 * BRL,
        iptu_base_bps: 110, // 1,10%
        wear_per_cycle: 2,
    },
    CitySpec {
        id: CityId::Suburbio,
        name: "Subúrbio",
        ideal_type: PropertyType::CasaSobrado,
        base_price_cents: 90_000 * BRL,
        base_rent_cents: 2_150 * BRL,
        iptu_base_bps: 65, // 0,65%
        wear_per_cycle: 2,
    },
    CitySpec {
        id: CityId::RuralAgro,
        name: "Rural / Agro",
        ideal_type: PropertyType::ChacaraGalpao,
        base_price_cents: 70_000 * BRL,
        base_rent_cents: 1_400 * BRL,
        iptu_base_bps: 40, // 0,40%
        wear_per_cycle: 2,
    },
    CitySpec {
        id: CityId::Litoral,
        name: "Litoral",
        ideal_type: PropertyType::FlatVeraneio,
        base_price_cents: 100_000 * BRL,
        base_rent_cents: 2_700 * BRL,
        iptu_base_bps: 95, // 0,95%
        wear_per_cycle: 3, // maresia
    },
];

/// Matriz de Fit Demográfico [city_idx][property_type_idx] em bps.
/// Colunas: [República, Apto, Casa, Chácara, Flat]
/// Cada cidade tem exatamente 1 Ideal (1,30–1,35), 2 Médios (0,90–1,05) e 2 Ruins (0,60–0,75).
pub const FIT_MATRIX_BPS: [[i64; PROPERTY_TYPE_COUNT]; CITY_COUNT] = [
    // Universitária
    [13_000, 10_000, 7_000, 6_000, 9_000],
    // Metrópole
    [10_500, 13_500, 7_500, 6_000, 9_500],
    // Subúrbio
    [6_500, 9_500, 13_000, 9_000, 6_000],
    // Rural / Agro
    [6_000, 6_500, 9_500, 13_500, 9_000],
    // Litoral
    [7_500, 9_500, 10_500, 6_000, 13_500],
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FitTier {
    Ideal,
    Medium,
    Bad,
}

pub const fn fit_bps(city: CityId, prop_type: PropertyType) -> i64 {
    FIT_MATRIX_BPS[city.index()][prop_type.index()]
}

pub const fn fit_tier(city: CityId, prop_type: PropertyType) -> FitTier {
    let bps = fit_bps(city, prop_type);
    if bps >= 12_500 {
        FitTier::Ideal
    } else if bps >= 8_000 {
        FitTier::Medium
    } else {
        FitTier::Bad
    }
}

pub const fn reoccupy_chance_bps(tier: FitTier) -> i64 {
    match tier {
        FitTier::Ideal => 8_500,  // 85%
        FitTier::Medium => 6_000, // 60%
        FitTier::Bad => 3_500,    // 35%
    }
}

/// Indica se um imóvel representa menos de 5% do patrimônio líquido atual
/// (elegível ao bônus de liquidez para girar ativos pequenos do início).
pub const fn is_small_exit_candidate(market_value_cents: i64, net_worth_cents: i64) -> bool {
    if net_worth_cents <= 0 || market_value_cents <= 0 {
        return false;
    }
    (market_value_cents as i128) * (SMALL_EXIT_NW_SHARE_DIVISOR as i128) < (net_worth_cents as i128)
}

/// Probabilidade trimestral (bps) de receber proposta espontânea de compra.
/// Influenciada por Fit demográfico, condição física, aquecimento de preço e giro de pequenos.
pub fn spontaneous_offer_chance_bps(
    tier: FitTier,
    condition: u8,
    price_mult_bps: i64,
    small_exit_bonus: bool,
) -> i64 {
    let base = match tier {
        FitTier::Ideal => 2_500,  // 25%
        FitTier::Medium => 1_500, // 15%
        FitTier::Bad => 800,      // 8%
    };
    let cond_delta = if condition >= 85 {
        500
    } else if condition <= 40 {
        -1_000
    } else if condition <= 60 {
        -500
    } else {
        0
    };
    let price_delta = if price_mult_bps >= BPS_ONE {
        (price_mult_bps - BPS_ONE) / 2
    } else {
        (price_mult_bps - BPS_ONE) / 3
    };
    let exit_delta = if small_exit_bonus {
        SMALL_EXIT_OFFER_BONUS_BPS
    } else {
        0
    };
    let max_cap = if small_exit_bonus { 8_000 } else { 6_500 };
    (base + cond_delta + price_delta + exit_delta).clamp(300, max_cap)
}

// ---------------------------------------------------------------------------
// Sazonalidade fixa (visível no calendário)
// ---------------------------------------------------------------------------
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Season {
    Summer,
    Autumn,
    Winter,
    Spring,
}

pub const fn season_for_cycle(cycle: u16) -> Season {
    let c = if cycle == 0 { 1 } else { ((cycle - 1) % 40) + 1 };
    match c {
        1..=10 => Season::Summer,
        11..=20 => Season::Autumn,
        21..=30 => Season::Winter,
        _ => Season::Spring,
    }
}

pub const fn seasonal_rent_delta_bps(city: CityId, cycle: u16) -> i64 {
    let c = if cycle == 0 { 1 } else { ((cycle - 1) % 40) + 1 };
    match (city, c) {
        (CityId::Litoral, 1..=10) => 2_500,
        (CityId::Universitaria, 1..=5) => -2_000,
        (CityId::Litoral, 21..=30) => -2_000,
        (CityId::Universitaria, 21..=25) => 1_500,
        _ => 0,
    }
}

pub const fn surprise_chance_bps(cycle: u16) -> i64 {
    if cycle >= SURPRISE_LATE_START_CYCLE {
        SURPRISE_CHANCE_LATE_BPS
    } else {
        SURPRISE_CHANCE_BASE_BPS
    }
}

// ---------------------------------------------------------------------------
// Catálogo de Previsões Anunciadas (Jornal do Dia)
// ---------------------------------------------------------------------------
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Reliability {
    Rumor, // 40%
    Trend, // 65%
    Alert, // 85%
}

impl Reliability {
    pub const fn prob_bps(self) -> i64 {
        match self {
            Reliability::Rumor => 4_000,
            Reliability::Trend => 6_500,
            Reliability::Alert => 8_500,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ForecastKind {
    NovoCurso,
    NovaLinhaMetro,
    SafraRecorde,
    AltaTemporada,
    IncentivoFiscal,
    EnchenteSevera,
    SecaProlongada,
    AumentoIptu,
    QuedaInfra,
    ApertoMonetario,
}

#[derive(Debug, Clone, Copy)]
pub struct ForecastSpec {
    pub kind: ForecastKind,
    pub label: &'static str,
    pub weight: u32,
    pub positive: bool,
    pub reliability_pair: [Reliability; 2], // 50/50 entre as duas opções
    pub price_delta_bps: i64,
    pub rent_delta_bps: i64,
    pub iptu_delta_bps: i64,
    pub iptu_duration_cycles: u8,
    pub condition_delta: i16,
    pub vacancy_extra_bps: i64,
    pub effect_duration_cycles: u8,
}

pub const FORECAST_SPECS: [ForecastSpec; 10] = [
    ForecastSpec {
        kind: ForecastKind::NovoCurso,
        label: "Novo Curso (Med/Tech)",
        weight: 10,
        positive: true,
        reliability_pair: [Reliability::Trend, Reliability::Trend],
        price_delta_bps: 2_500,
        rent_delta_bps: 3_500,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::NovaLinhaMetro,
        label: "Nova Linha Metrô/Rodovia",
        weight: 12,
        positive: true,
        reliability_pair: [Reliability::Rumor, Reliability::Trend],
        price_delta_bps: 5_000,
        rent_delta_bps: 2_000,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::SafraRecorde,
        label: "Safra Recorde / Porto",
        weight: 8,
        positive: true,
        reliability_pair: [Reliability::Trend, Reliability::Trend],
        price_delta_bps: 3_500,
        rent_delta_bps: 5_500,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::AltaTemporada,
        label: "Alta Temporada Estendida",
        weight: 8,
        positive: true,
        reliability_pair: [Reliability::Alert, Reliability::Alert],
        price_delta_bps: 2_000,
        rent_delta_bps: 5_000,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::IncentivoFiscal,
        label: "Incentivo Fiscal (IPTU)",
        weight: 7,
        positive: true,
        reliability_pair: [Reliability::Rumor, Reliability::Rumor],
        price_delta_bps: 0,
        rent_delta_bps: 0,
        iptu_delta_bps: -4_000,
        iptu_duration_cycles: 6,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::EnchenteSevera,
        label: "Enchente Severa",
        weight: 14,
        positive: false,
        reliability_pair: [Reliability::Trend, Reliability::Alert],
        price_delta_bps: -1_000,
        rent_delta_bps: 0,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: -25,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::SecaProlongada,
        label: "Seca Prolongada",
        weight: 10,
        positive: false,
        reliability_pair: [Reliability::Trend, Reliability::Alert],
        price_delta_bps: -2_500,
        rent_delta_bps: -5_500,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 4,
    },
    ForecastSpec {
        kind: ForecastKind::AumentoIptu,
        label: "Aumento de IPTU",
        weight: 12,
        positive: false,
        reliability_pair: [Reliability::Trend, Reliability::Trend],
        price_delta_bps: 0,
        rent_delta_bps: 0,
        iptu_delta_bps: 8_000,
        iptu_duration_cycles: 8,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::QuedaInfra,
        label: "Queda de Infraestrutura",
        weight: 8,
        positive: false,
        reliability_pair: [Reliability::Trend, Reliability::Trend],
        price_delta_bps: -2_000,
        rent_delta_bps: -3_000,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: -10,
        vacancy_extra_bps: 0,
        effect_duration_cycles: 0,
    },
    ForecastSpec {
        kind: ForecastKind::ApertoMonetario,
        label: "Aperto Monetário (Juros)",
        weight: 11,
        positive: false,
        reliability_pair: [Reliability::Trend, Reliability::Trend],
        price_delta_bps: -1_800,
        rent_delta_bps: 0,
        iptu_delta_bps: 0,
        iptu_duration_cycles: 0,
        condition_delta: 0,
        vacancy_extra_bps: 1_000,
        effect_duration_cycles: 5,
    },
];

/// Pesos de cidade para Enchente Severa: Metrópole 50%, Litoral 35%, Subúrbio 15%.
pub const FLOOD_CITY_WEIGHTS: [u32; CITY_COUNT] = [0, 45, 20, 0, 35];

/// Pesos de cidade para Enchente Relâmpago: Metrópole 50%, Litoral 50%.
pub const FLASH_FLOOD_CITY_WEIGHTS: [u32; CITY_COUNT] = [0, 50, 0, 0, 50];

pub fn forecast_spec(kind: ForecastKind) -> &'static ForecastSpec {
    &FORECAST_SPECS[kind as usize]
}

/// Peso ajustado pela estação (Verão dobra Enchente; Inverno dobra Seca).
pub fn forecast_weight_for_cycle(kind: ForecastKind, cycle: u16) -> u32 {
    let base = forecast_spec(kind).weight;
    match (season_for_cycle(cycle), kind) {
        (Season::Summer, ForecastKind::EnchenteSevera) => base * 2,
        (Season::Winter, ForecastKind::SecaProlongada) => base * 2,
        _ => base,
    }
}

// ---------------------------------------------------------------------------
// Catálogo de Eventos Surpresa (Cisnes Negros)
// ---------------------------------------------------------------------------
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SurpriseKind {
    FundoEstrangeiro,
    EmpresaAncora,
    VerbaEmergencia,
    IncendioFalha,
    MultaFiscal,
    GreveTransportes,
    EnchenteRelampago,
    InadimplenciaMassa,
}

#[derive(Debug, Clone, Copy)]
pub struct SurpriseSpec {
    pub kind: SurpriseKind,
    pub label: &'static str,
    pub weight: u32,
    pub positive: bool,
    pub price_delta_bps: i64,
    pub rent_delta_bps: i64,
    pub condition_delta: i16,
    pub vacancy_extra_bps: i64,
    pub duration_cycles: u8,
}

pub const SURPRISE_SPECS: [SurpriseSpec; 8] = [
    SurpriseSpec {
        kind: SurpriseKind::FundoEstrangeiro,
        label: "Fundo Estrangeiro Compra Lotes",
        weight: 15,
        positive: true,
        price_delta_bps: 3_500,
        rent_delta_bps: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        duration_cycles: 0,
    },
    SurpriseSpec {
        kind: SurpriseKind::EmpresaAncora,
        label: "Empresa Âncora Instala Sede",
        weight: 12,
        positive: true,
        price_delta_bps: 0,
        rent_delta_bps: 3_000,
        condition_delta: 0,
        vacancy_extra_bps: -10_000, // vacância zero
        duration_cycles: 3,
    },
    SurpriseSpec {
        kind: SurpriseKind::VerbaEmergencia,
        label: "Verba Federal de Emergência",
        weight: 8,
        positive: true,
        price_delta_bps: 0,
        rent_delta_bps: 0,
        condition_delta: 15,
        vacancy_extra_bps: 0,
        duration_cycles: 0,
    },
    SurpriseSpec {
        kind: SurpriseKind::IncendioFalha,
        label: "Incêndio / Falha Estrutural",
        weight: 18,
        positive: false,
        price_delta_bps: 0,
        rent_delta_bps: 0,
        condition_delta: -45,
        vacancy_extra_bps: 0,
        duration_cycles: 0,
    },
    SurpriseSpec {
        kind: SurpriseKind::MultaFiscal,
        label: "Multa Fiscal / Vistoria",
        weight: 12,
        positive: false,
        price_delta_bps: 0,
        rent_delta_bps: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        duration_cycles: 0,
    },
    SurpriseSpec {
        kind: SurpriseKind::GreveTransportes,
        label: "Greve Local de Transportes",
        weight: 13,
        positive: false,
        price_delta_bps: 0,
        rent_delta_bps: -3_000,
        condition_delta: 0,
        vacancy_extra_bps: 2_000,
        duration_cycles: 3,
    },
    SurpriseSpec {
        kind: SurpriseKind::EnchenteRelampago,
        label: "Enchente Relâmpago",
        weight: 12,
        positive: false,
        price_delta_bps: 0,
        rent_delta_bps: 0,
        condition_delta: -30,
        vacancy_extra_bps: 0,
        duration_cycles: 0,
    },
    SurpriseSpec {
        kind: SurpriseKind::InadimplenciaMassa,
        label: "Inadimplência em Massa",
        weight: 10,
        positive: false,
        price_delta_bps: 0,
        rent_delta_bps: 0,
        condition_delta: 0,
        vacancy_extra_bps: 0,
        duration_cycles: 1,
    },
];

pub fn surprise_spec(kind: SurpriseKind) -> &'static SurpriseSpec {
    &SURPRISE_SPECS[kind as usize]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pesos_das_previsoes_somam_100_e_45_55() {
        let total: u32 = FORECAST_SPECS.iter().map(|s| s.weight).sum();
        let pos: u32 = FORECAST_SPECS.iter().filter(|s| s.positive).map(|s| s.weight).sum();
        assert_eq!(total, 100);
        assert_eq!(pos, 45);
    }

    #[test]
    fn pesos_das_surpresas_somam_100_e_35_65() {
        let total: u32 = SURPRISE_SPECS.iter().map(|s| s.weight).sum();
        let pos: u32 = SURPRISE_SPECS.iter().filter(|s| s.positive).map(|s| s.weight).sum();
        assert_eq!(total, 100);
        assert_eq!(pos, 35);
    }

    #[test]
    fn cada_cidade_tem_1_ideal_2_medios_2_ruins() {
        for city in CityId::ALL {
            let mut ideal = 0;
            let mut medium = 0;
            let mut bad = 0;
            for pt in PropertyType::ALL {
                match fit_tier(city, pt) {
                    FitTier::Ideal => ideal += 1,
                    FitTier::Medium => medium += 1,
                    FitTier::Bad => bad += 1,
                }
            }
            assert_eq!((ideal, medium, bad), (1, 2, 2), "cidade {city:?}");
            assert_eq!(fit_tier(city, city.spec().ideal_type), FitTier::Ideal);
        }
    }
}
