import type { CityId, FitTier, PropertyType, Season } from './engine';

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
