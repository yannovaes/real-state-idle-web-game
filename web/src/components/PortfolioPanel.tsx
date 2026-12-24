import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Hammer,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { Action, CityView, FitTier, PropertyStatus, PropertyView, SaleMode } from '../lib/engine';
import {
  CITY_LABELS,
  FIT_TIER_LABELS,
  formatBRL,
  formatPercentBps,
  PROPERTY_TYPE_LABELS,
} from '../lib/format';

interface PortfolioPanelProps {
  cashCents: number;
  isActive: boolean;
  properties: PropertyView[];
  cities: CityView[];
  highlightedPropId: number | null;
  onAction: (action: Action) => boolean;
}

const FIT_BADGE: Record<FitTier, string> = {
  ideal: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
  medium: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  bad: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
};

const STATUS_LABEL: Record<PropertyStatus, { text: string; cls: string }> = {
  rented: { text: 'Alugado', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  vacant: { text: 'Vago', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  for_sale: { text: 'À Venda', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
};

function conditionBarColor(cond: number): string {
  if (cond >= 85) return 'bg-emerald-500';
  if (cond > 60) return 'bg-sky-400';
  if (cond > 40) return 'bg-amber-400';
  return 'bg-rose-500';
}

function calcRenovationCost(basePriceCents: number, current: number, target: number): number {
  if (target <= current) return 0;
  return Math.floor((basePriceCents * (target - current) * 35) / 10_000);
}

export function PortfolioPanel({
  cashCents,
  isActive,
  properties,
  cities,
  highlightedPropId,
  onAction,
}: PortfolioPanelProps) {
  if (properties.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-8 text-center text-xs text-slate-400">
        Sua carteira está vazia. Compre imóveis na aba <strong>Mercado</strong> para gerar renda e
        se proteger da inflação de 1%/trimestre.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {properties.map((prop) => {
        const city = cities.find((c) => c.id === prop.city);
        const statusInfo = STATUS_LABEL[prop.status];
        const marketGainCents = prop.market_value_cents - prop.purchase_price_cents;
        const marketGainBps =
          prop.purchase_price_cents > 0
            ? Math.round((marketGainCents * 10_000) / prop.purchase_price_cents)
            : 0;

        const canReno100 = prop.condition < 100 && cashCents >= prop.renovate_to_100_cost_cents;
        const quickTarget = 65;
        const showQuickReno = prop.condition < quickTarget && city !== undefined;
        const quickRenoCost = showQuickReno
          ? calcRenovationCost(city.base_price_cents, prop.condition, quickTarget)
          : 0;
        const canQuickReno = showQuickReno && cashCents >= quickRenoCost;

        const pendingGross = prop.pending_offer_price_cents;
        const pendingNet =
          pendingGross !== null
            ? pendingGross - Math.floor((pendingGross * 500) / 10_000)
            : null;
        const pendingProfit =
          pendingNet !== null ? pendingNet - prop.purchase_price_cents : null;

        const isHighlighted = highlightedPropId === prop.id;

        const setSaleMode = (mode: SaleMode) => {
          onAction({ type: 'set_sale_mode', prop_id: prop.id, mode });
        };

        return (
          <article
            id={`prop-${prop.id}`}
            key={prop.id}
            className={`rounded-xl border p-3.5 space-y-2.5 transition-all duration-300 ${
              isHighlighted
                ? 'ring-2 ring-amber-400 border-amber-400 bg-amber-500/10'
                : pendingGross !== null
                  ? 'border-sky-500/60 bg-sky-950/20'
                  : prop.lawsuit_prob_bps > 0
                    ? 'border-rose-500/45 bg-rose-950/15'
                    : 'border-slate-800 bg-slate-950/75'
            }`}
          >
            {pendingGross !== null && pendingNet !== null && pendingProfit !== null && (
              <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-sky-200">
                    Proposta: {formatBRL(pendingGross)} (líquido após 5%:{' '}
                    <span className="text-white">{formatBRL(pendingNet)}</span>)
                  </p>
                  <p className="text-[11px] text-sky-200/80">
                    vs compra:{' '}
                    <strong className={pendingProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      {pendingProfit >= 0 ? '+' : ''}
                      {formatBRL(pendingProfit)}
                    </strong>{' '}
                    • Expira ao avançar.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isActive}
                    onClick={() =>
                      onAction({ type: 'respond_offer', prop_id: prop.id, accept: true })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Aceitar
                  </button>
                  <button
                    type="button"
                    disabled={!isActive}
                    onClick={() =>
                      onAction({ type: 'respond_offer', prop_id: prop.id, accept: false })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    Recusar
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono font-bold text-slate-300">
                    #{prop.id}
                  </span>
                  <h3 className="text-sm font-bold text-white">
                    {PROPERTY_TYPE_LABELS[prop.prop_type]}
                  </h3>
                  <span className="text-xs text-slate-400">• {CITY_LABELS[prop.city]}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  T{prop.acquired_cycle} por {formatBRL(prop.purchase_price_cents)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${FIT_BADGE[prop.fit_tier]}`}
                >
                  {FIT_TIER_LABELS[prop.fit_tier]}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusInfo.cls}`}
                >
                  {prop.sale_mode === 'fire_sale' ? 'Liquidação' : statusInfo.text}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-900/80 border border-slate-800/80 p-2 text-xs">
              <div>
                <p className="text-[10px] text-slate-500">Valor Atual</p>
                <p className="font-bold text-white">{formatBRL(prop.market_value_cents)}</p>
                <p
                  className={`text-[10px] inline-flex items-center gap-0.5 ${
                    marketGainCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {marketGainCents >= 0 ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {formatPercentBps(marketGainBps, true)}
                </p>
              </div>

              <div>
                <p className="text-[10px] text-slate-500">Aluguel / Trim</p>
                <p
                  className={`font-bold ${
                    prop.status === 'rented' ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  {prop.status === 'rented' ? formatBRL(prop.estimated_rent_cents) : 'R$ 0'}
                </p>
                {prop.status !== 'rented' && (
                  <p className="text-[10px] text-slate-500">
                    Pot. {formatBRL(prop.estimated_rent_cents)}
                  </p>
                )}
              </div>

              <div>
                <p className="text-[10px] text-slate-500">IPTU / Desgaste</p>
                <p className="font-bold text-rose-300">-{formatBRL(prop.estimated_iptu_cents)}</p>
                {city && (
                  <p className="text-[10px] text-slate-500">-{city.wear_per_cycle} pts/trim</p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  Condição: <strong className="text-white">{prop.condition}%</strong>
                </span>
                <span className="text-[11px] text-slate-400">
                  {prop.condition >= 85
                    ? 'Exemplar'
                    : prop.condition <= 40
                      ? 'Risco judicial'
                      : prop.condition <= 60
                        ? 'Risco de multa (8%)'
                        : 'Regular'}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${conditionBarColor(prop.condition)}`}
                  style={{ width: `${prop.condition}%` }}
                />
              </div>

              {prop.lawsuit_prob_bps > 0 && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  <span>
                    <strong>{formatPercentBps(prop.lawsuit_prob_bps)}</strong> chance de processo •
                    Indenização: <strong>{formatBRL(prop.lawsuit_penalty_cents)}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                {prop.condition < 100 && (
                  <button
                    type="button"
                    disabled={!isActive || !canReno100}
                    onClick={() =>
                      onAction({
                        type: 'renovate',
                        prop_id: prop.id,
                        target_condition: 100,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Hammer className="h-3.5 w-3.5" />
                    100% ({formatBRL(prop.renovate_to_100_cost_cents)})
                  </button>
                )}
                {showQuickReno && (
                  <button
                    type="button"
                    disabled={!isActive || !canQuickReno}
                    onClick={() =>
                      onAction({
                        type: 'renovate',
                        prop_id: prop.id,
                        target_condition: quickTarget,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    {quickTarget}% ({formatBRL(quickRenoCost)})
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Modo de venda"
                className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={() => setSaleMode('none')}
                  className={`rounded-md px-2 py-1 font-semibold transition cursor-pointer ${
                    prop.sale_mode === 'none'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Alugar
                </button>
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={() => setSaleMode('normal')}
                  className={`rounded-md px-2 py-1 font-semibold transition cursor-pointer ${
                    prop.sale_mode === 'normal'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Vender ({formatPercentBps(prop.sale_offer_chance_normal_bps)})
                </button>
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={() => setSaleMode('fire_sale')}
                  className={`rounded-md px-2 py-1 font-semibold transition cursor-pointer ${
                    prop.sale_mode === 'fire_sale'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Liquidar ({formatPercentBps(prop.sale_offer_chance_fire_bps)})
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
