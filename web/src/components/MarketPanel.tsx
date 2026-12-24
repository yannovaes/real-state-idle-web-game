import { Check, Landmark, Sparkles, Tag } from 'lucide-react';
import type { Action, CityView, FitTier, MarketOffer } from '../lib/engine';
import {
  CITY_LABELS,
  FIT_TIER_LABELS,
  formatBRL,
  formatMultiplierBps,
  formatPercentBps,
  PROPERTY_TYPE_LABELS,
} from '../lib/format';

interface MarketPanelProps {
  cycle: number;
  cashCents: number;
  availableCreditCents: number;
  isActive: boolean;
  offers: MarketOffer[];
  cities: CityView[];
  onAction: (action: Action) => boolean;
  onRequestCredit: (shortfallCents: number) => void;
}

const FIT_BADGE: Record<FitTier, string> = {
  ideal: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  medium: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  bad: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
};

export function MarketPanel({
  cycle,
  cashCents,
  availableCreditCents,
  isActive,
  offers,
  cities,
  onAction,
  onRequestCredit,
}: MarketPanelProps) {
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
          <span>Condição 100% e já alugados na compra.</span>
        </div>
        <span className="text-xs text-slate-400">
          Poder de compra:{' '}
          <strong className="text-white">{formatBRL(cashCents + availableCreditCents)}</strong>{' '}
          <span className="text-sky-300">(c/ crédito)</span>
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {offers.map((offer) => {
          const city = cities.find((c) => c.id === offer.city);
          const canAfford = cashCents >= offer.price_cents;
          const shortfall = Math.max(0, offer.price_cents - cashCents);
          const creditCovers = !canAfford && shortfall <= availableCreditCents;
          const isBargain = offer.spread_bps <= -500;
          const isOverpriced = offer.spread_bps >= 500;

          const estRent = city
            ? Math.floor(
                (Math.floor((city.base_rent_cents * offer.fit_bps) / 10_000) *
                  city.effective_rent_mult_bps) /
                  10_000,
              )
            : 0;

          return (
            <article
              key={offer.index}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                offer.sold
                  ? 'border-slate-800/70 bg-slate-950/40 opacity-55'
                  : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">
                      {PROPERTY_TYPE_LABELS[offer.prop_type]}
                    </p>
                    <p className="text-xs text-slate-400">{CITY_LABELS[offer.city]}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${FIT_BADGE[offer.fit_tier]}`}
                  >
                    {FIT_TIER_LABELS[offer.fit_tier]} ({formatMultiplierBps(offer.fit_bps)})
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold text-white">{formatBRL(offer.price_cents)}</p>
                    <p className="text-[11px] text-slate-400">
                      Real: {formatBRL(offer.market_value_cents)}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      isBargain
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : isOverpriced
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    <Tag className="h-3 w-3" />
                    {formatPercentBps(offer.spread_bps, true)}
                    {isBargain ? ' Barganha' : isOverpriced ? ' Ágio' : ''}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800/80 pt-2">
                  <span>
                    Aluguel est.: <strong className="text-emerald-300">{formatBRL(estRent)}/trim</strong>
                  </span>
                  {city && (
                    <span>
                      Preço cidade:{' '}
                      <strong className="text-slate-200">{formatMultiplierBps(city.price_mult_bps)}</strong>
                    </span>
                  )}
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
                  Comprar por {formatBRL(offer.price_cents)}
                </button>
              ) : creditCovers ? (
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={() => onRequestCredit(shortfall)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-40 py-2 text-xs font-bold text-sky-200 transition cursor-pointer"
                >
                  <Landmark className="h-3.5 w-3.5" />
                  Usar crédito (+{formatBRL(shortfall)})
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-lg bg-slate-800 text-slate-500 py-2 text-xs font-bold cursor-not-allowed"
                >
                  Faltam {formatBRL(shortfall)}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
