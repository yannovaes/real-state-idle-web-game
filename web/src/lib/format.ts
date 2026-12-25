import type { CityId, FitTier, PropertyScale, PropertyType, Season } from './engine';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

const brlExactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBRL(cents: number, exact = false): string {
  const value = cents / 100;
  return exact ? brlExactFormatter.format(value) : brlFormatter.format(value);
}

export function formatMultiplierBps(bps: number): string {
  return `${(bps / 10_000).toFixed(2).replace('.', ',')}x`;
}

export function formatPercentBps(bps: number, signed = false): string {
  const pct = bps / 100;
  const sign = signed && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(pct % 1 === 0 ? 0 : 1).replace('.', ',')}%`;
}

export const CITY_LABELS: Record<CityId, string> = {
  universitaria: 'Universitária',
  metropole: 'Metrópole',
  suburbio: 'Subúrbio',
  rural_agro: 'Rural / Agro',
  litoral: 'Litoral',
};

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  republica_studio: 'República / Studio',
  apto_sala: 'Apto / Sala',
  casa_sobrado: 'Casa / Sobrado',
  chacara_galpao: 'Chácara / Galpão',
  flat_veraneio: 'Flat / Veraneio',
};

export const FIT_TIER_LABELS: Record<FitTier, string> = {
  ideal: 'Fit Ideal',
  medium: 'Fit Médio',
  bad: 'Fit Ruim',
};

export const SEASON_LABELS: Record<Season, string> = {
  summer: 'Verão',
  autumn: 'Outono',
  winter: 'Inverno',
  spring: 'Primavera',
};

const ERROR_MESSAGES: Record<string, string> = {
  guest_daily_forbidden: 'O Desafio Diário exige uma conta cadastrada. Saia do modo Visitante e crie sua conta gratuita para participar.',
  seed_already_used: 'Esta seed já foi jogada nesta conta e não pode ser reutilizada.',
  daily_already_played: 'Você já usou sua tentativa oficial do Desafio Diário de hoje. Volte amanhã (UTC) para a nova seed!',
  server_busy: 'Servidor temporariamente sobrecarregado. Tente novamente em instantes.',
  rate_limited: 'Muitas requisições em sequência. Aguarde alguns segundos e tente novamente.',
  passwords_do_not_match: 'As senhas informadas não coincidem.',
  invalid_username: 'Usuário deve ter de 3 a 24 caracteres (letras, números, _ ou -).',
  invalid_email: 'Informe um e-mail válido.',
  invalid_password_length: 'A senha deve ter entre 8 e 128 caracteres.',
  email_already_taken: 'Este e-mail já está cadastrado.',
  username_already_taken: 'Este nome de usuário já está em uso.',
  invalid_credentials: 'Usuário/e-mail ou senha incorretos.',
  missing_authorization: 'Sessão expirada. Entre novamente.',
  invalid_or_expired_token: 'Sua sessão expirou. Faça login novamente.',
  invalid_or_expired_match_token: 'O token desta partida expirou (limite de 48h).',
  match_already_submitted: 'O placar desta partida já foi registrado no ranking.',
  illegal_action_log: 'A validação do servidor rejeitou o log de ações.',
  engine_version_mismatch: 'Nova versão do jogo disponível. Recarregue a página para atualizar.',
  InsufficientCash: 'Caixa insuficiente para realizar esta operação.',
  DebtLimitExceeded: 'Limite máximo de crédito atingido (60% do patrimônio líquido).',
  ExceedsDebt: 'O valor informado é maior que a sua dívida atual.',
  OfferAlreadyBought: 'Esta oferta já foi comprada neste ciclo.',
  GameNotActive: 'Esta partida já foi encerrada.',
};

export function formatErrorMessage(code: string): string {
  return ERROR_MESSAGES[code] ?? `Erro inesperado: ${code}`;
}

export interface PropertyScaleMeta {
  multiplier: number;
  label: string;
  shortLabel: string;
  rentBonusBps: number;
  renoDiscountBps: number;
  leaveChancePct: number;
}

export const PROPERTY_SCALE_META: Record<PropertyScale, PropertyScaleMeta> = {
  standard: {
    multiplier: 1,
    label: 'Padrão (1×)',
    shortLabel: '1×',
    rentBonusBps: 0,
    renoDiscountBps: 0,
    leaveChancePct: 10,
  },
  medium: {
    multiplier: 3,
    label: 'Médio Porte (3×)',
    shortLabel: '3×',
    rentBonusBps: 600,
    renoDiscountBps: 1_000,
    leaveChancePct: 8,
  },
  large: {
    multiplier: 8,
    label: 'Grande Porte (8×)',
    shortLabel: '8×',
    rentBonusBps: 1_200,
    renoDiscountBps: 2_000,
    leaveChancePct: 6,
  },
};

const SCALED_PROPERTY_NAMES: Record<PropertyType, Record<PropertyScale, string>> = {
  republica_studio: {
    standard: 'República / Studio',
    medium: 'Residencial Estudantil',
    large: 'Prédio Universitário',
  },
  apto_sala: {
    standard: 'Apto / Sala',
    medium: 'Andar Corporativo',
    large: 'Torre Comercial',
  },
  casa_sobrado: {
    standard: 'Casa / Sobrado',
    medium: 'Condomínio de Casas',
    large: 'Loteamento Residencial',
  },
  chacara_galpao: {
    standard: 'Chácara / Galpão',
    medium: 'Fazenda / Galpão Log.',
    large: 'Complexo Agro',
  },
  flat_veraneio: {
    standard: 'Flat / Veraneio',
    medium: 'Pousada / Aparthotel',
    large: 'Resort Boutique',
  },
};

export function getScaledPropertyName(
  propType: PropertyType,
  scale: PropertyScale = 'standard',
): string {
  return SCALED_PROPERTY_NAMES[propType]?.[scale] ?? PROPERTY_TYPE_LABELS[propType];
}
