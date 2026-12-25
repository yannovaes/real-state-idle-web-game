import { Building2, Check, Landmark, Sparkles, Tag } from 'lucide-react';
import type { Action, CityView, FitTier, MarketOffer, PropertyScale } from '../lib/engine';
import {
  CITY_LABELS,
  FIT_TIER_LABELS,
  formatBRL,
  formatPercentBps,
  getScaledPropertyName,
  PROPERTY_SCALE_META,
} from '../lib/format';

interface MarketPanelProps {
  cycle: number;
  cashCents: number;
  netWorthCents?: number;
  availableCreditCents: number;
  creditTight: boolean;
  isActive: boolean;
  offers: MarketOffer[];
  cities: CityView[];
  onAction: (action: Action) => boolean;
  onRequestCredit?: (shortfallCents: number) => void;
}

const FIT_BADGE: Record<FitTier, string> = {
  ideal: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  medium: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  bad: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
};

const SCALE_BADGE: Record<PropertyScale, string> = {
  standard: 'border-slate-700 bg-slate-800/80 text-slate-300',
  medium: 'border-sky-500/45 bg-sky-500/15 text-sky-200',
  large: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
};

const SCALE_CARD_BORDER: Record<PropertyScale, string> = {
  standard: 'border-slate-800 bg-slate-950/75 hover:border-slate-700',
  medium: 'border-sky-500/35 bg-slate-950/85 hover:border-sky-400/60',
  large: 'border-amber-500/45 bg-amber-950/15 hover:border-amber-400/70',
};

export function MarketPanel({
  cycle,
  cashCents,
  netWorthCents = 0,
  availableCreditCents,
  creditTight,
  isActive,
  offers,
  cities,
  onAction,
}: MarketPanelProps) {
  const handleFinanceAndBuy = (offerIndex: number, shortfall: number) => {
    const borrowed = onAction({ type: 'borrow', amount_cents: shortfall });
    if (borrowed) {
      onAction({ type: 'buy', offer_index: offerIndex });
    }
  };

  const nextScaleHint =
    netWorthCents < 650_000 * 100
      ? 'Médio Porte (3×) desbloqueia com R$ 650k de patrimônio'
      : netWorthCents < 1_500_000 * 100
        ? 'Médio Porte (3×) ativo • Grande Porte (8×) desbloqueia em R$ 1,5M'
        : 'Todos os portes ativos (3× e 8× com bônus de escala)';

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          {cycle === 1 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3 w-3" />
              Feirão Inicial
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-slate-300">
            <Building2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            {nextScaleHint}
          </span>
        </div>
        <span className="text-xs text-slate-400">
          Poder de compra total:{' '}
          <strong className="text-white">{formatBRL(cashCents + availableCreditCents)}</strong>{' '}
          <span className="text-sky-300">(caixa + crédito)</span>
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {offers.map((offer) => {
          const city = cities.find((c) => c.id === offer.city);
          const scaleMeta = PROPERTY_SCALE_META[offer.scale ?? 'standard'];
          const canAfford = cashCents >= offer.price_cents;
          const shortfall = Math.max(0, offer.price_cents - cashCents);
          const creditCovers = !canAfford && shortfall <= availableCreditCents;
          const isBargain = offer.spread_bps <= -500;
          const isOverpriced = offer.spread_bps >= 500;

          const estRent = city
            ? Math.floor(
                (Math.floor(
                  (Math.floor(
                    (city.base_rent_cents * scaleMeta.multiplier * (10_000 + scaleMeta.rentBonusBps)) /
                      10_000,
                  ) *
                    offer.fit_bps) /
                    10_000,
                ) *
                  city.effective_rent_mult_bps) /
                  10_000,
              )
            : 0;
          const estIptu = (city?.estimated_iptu_cents ?? 0) * scaleMeta.multiplier;
          const netReturnCents = estRent - estIptu;
          const netYieldBps =
            offer.price_cents > 0 ? Math.round((netReturnCents * 10_000) / offer.price_cents) : 0;

          return (
            <article
              key={offer.index}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                offer.sold
                  ? 'border-slate-800/70 bg-slate-950/40 opacity-55'
                  : SCALE_CARD_BORDER[offer.scale ?? 'standard']
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-bold text-white">
                        {getScaledPropertyName(offer.prop_type, offer.scale)}
                      </p>
                      {offer.scale !== 'standard' && (
                        <span
                          title={`Porte ${scaleMeta.label}: +${scaleMeta.rentBonusBps / 100}% aluguel, -${scaleMeta.renoDiscountBps / 100}% custo de reforma e apenas ${scaleMeta.leaveChancePct}% chance de saída de inquilino/trim.`}
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold cursor-help ${SCALE_BADGE[offer.scale]}`}
                        >
                          {scaleMeta.label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">{CITY_LABELS[offer.city]}</p>
                  </div>
                  <span
                    title={`Fit demográfico (${(offer.fit_bps / 10_000).toFixed(2).replace('.', ',')}x no aluguel): afeta o valor do aluguel, velocidade de reocupação quando vago, chance de proposta espontânea e prioridade no leilão forçado.`}
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold cursor-help ${FIT_BADGE[offer.fit_tier]}`}
                  >
                    {FIT_TIER_LABELS[offer.fit_tier]}
                  </span>
                </div>

                {offer.scale !== 'standard' && (
                  <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold">Economia de escala:</span>
                    <span>+{scaleMeta.rentBonusBps / 100}% aluguel</span>
                    <span>• -{scaleMeta.renoDiscountBps / 100}% reforma</span>
                    <span>• {scaleMeta.leaveChancePct}% saída inquilino</span>
                  </div>
                )}

                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold text-white">{formatBRL(offer.price_cents)}</p>
                    <p className="text-[11px] text-slate-400">
                      Valor de mercado: {formatBRL(offer.market_value_cents)}
                    </p>
                  </div>
                  <span
                    title="Diferença entre o preço pedido na oferta e o valor atual de mercado"
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      isBargain
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : isOverpriced
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    <Tag className="h-3 w-3" />
                    {formatPercentBps(offer.spread_bps, true)}{' '}
                    {isBargain ? 'desconto' : isOverpriced ? 'acima' : 'mercado'}
                  </span>
                </div>

                <div className="rounded-lg border border-slate-800/80 bg-slate-900/80 px-2.5 py-2 space-y-0.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Retorno líquido / trim</span>
                    <strong
                      className={netReturnCents >= 0 ? 'text-emerald-300' : 'text-rose-300'}
                    >
                      {netReturnCents >= 0 ? '+' : ''}
                      {formatBRL(netReturnCents)}{' '}
                      <span className="text-[11px] font-semibold text-emerald-400/80">
                        ({formatPercentBps(netYieldBps)})
                      </span>
                    </strong>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Aluguel {formatBRL(estRent)} − IPTU {formatBRL(estIptu)}
                    </span>
                    {city && <span>Desgaste -{city.wear_per_cycle}%/trim</span>}
                  </div>
                </div>
              </div>

              {offer.sold ? (
                <div className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  Adquirido
                </div>
              ) : canAfford ? (
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={() => onAction({ type: 'buy', offer_index: offer.index })}
                  className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 py-2 text-xs font-bold text-slate-950 transition cursor-pointer disabled:cursor-not-allowed"
                >
                  Comprar à vista ({formatBRL(offer.price_cents)})
                </button>
              ) : creditCovers ? (
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={() => handleFinanceAndBuy(offer.index, shortfall)}
                  title={`Toma ${formatBRL(shortfall)} no banco a ${creditTight ? '2,8%' : '1,4%'}/trim e conclui a compra em 1 clique`}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 py-2 px-2 text-xs font-bold text-sky-200 transition cursor-pointer"
                >
                  <Landmark className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Financiar e Comprar (+{formatBRL(shortfall)} dívida •{' '}
                    {creditTight ? '2,8%' : '1,4%'}/t)
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-lg bg-slate-800 text-slate-500 py-2 text-xs font-bold cursor-not-allowed"
                >
                  Sem limite — faltam {formatBRL(shortfall - availableCreditCents)}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
