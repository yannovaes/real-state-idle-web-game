import { AlertTriangle, MapPin, Sparkles, TrendingUp } from 'lucide-react';
import type { ActiveEffect, CityView, ForecastView } from '../lib/engine';
import { formatMultiplierBps, formatPercentBps } from '../lib/format';

interface CitiesStripProps {
  cities: CityView[];
  forecasts: ForecastView[];
  effects: ActiveEffect[];
}

function multColor(bps: number, invert = false): string {
  const positive = invert ? bps < 10_000 : bps > 10_000;
  const negative = invert ? bps > 10_000 : bps < 10_000;
  if (positive) return 'text-emerald-400';
  if (negative) return 'text-rose-400';
  return 'text-slate-300';
}

function deltaBadge(bps: number): string {
  const diff = bps - 10_000;
  if (diff === 0) return 'média';
  return formatPercentBps(diff, true);
}

export function CitiesStrip({ cities, forecasts, effects }: CitiesStripProps) {
  return (
    <section aria-label="Indicadores por cidade" className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
        <span>
          <strong className="text-slate-200">Indicadores por Cidade</strong> — multiplicadores vs
          média histórica (1,00x)
        </span>
        <span className="text-slate-500">
          IPTU acima de 1,00x encarece o imposto trimestral • Passe o mouse para detalhes
        </span>
      </div>

      <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
        {cities.map((city) => {
          const cityForecasts = forecasts.filter(
            (f) => f.target_city === city.id || f.target_city === null,
          );
          const cityEffects = effects.filter((e) => e.city === city.id || e.city === null);
          const hasRisk = cityForecasts.some((f) => !f.positive);
          const hasBull = cityForecasts.some((f) => f.positive);
          const effectNames = cityEffects.map((e) => e.title).join(', ');

          return (
            <div
              key={city.id}
              className="rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2.5 flex flex-col justify-between gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-white flex items-center gap-1 truncate">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {city.name}
                </span>

                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  {city.seasonal_rent_delta_bps !== 0 && (
                    <span
                      title="Ajuste sazonal aplicado ao aluguel desta cidade nesta estação"
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        city.seasonal_rent_delta_bps > 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      Sazonal {formatPercentBps(city.seasonal_rent_delta_bps, true)}
                    </span>
                  )}
                  {cityEffects.length > 0 && (
                    <span
                      title={`Eventos ativos nesta cidade: ${effectNames}`}
                      className="inline-flex items-center gap-0.5 rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      {cityEffects.length} {cityEffects.length === 1 ? 'evento' : 'eventos'}
                    </span>
                  )}
                  {hasBull && (
                    <span
                      title="Há previsão ou boato positivo para esta cidade"
                      className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                    >
                      <TrendingUp className="h-2.5 w-2.5" />
                      Alta
                    </span>
                  )}
                  {hasRisk && (
                    <span
                      title="Há alerta ou boato de risco para esta cidade"
                      className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300"
                    >
                      <AlertTriangle className="h-2.5 w-2.5" />
                      Risco
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[11px] border-t border-slate-800/80 pt-1.5">
                <div title="Multiplicador do valor de compra e venda dos imóveis nesta cidade">
                  <p className="text-[10px] text-slate-500">Preço imóvel</p>
                  <p className={`font-bold ${multColor(city.price_mult_bps)}`}>
                    {formatMultiplierBps(city.price_mult_bps)}
                  </p>
                  <p className="text-[10px] text-slate-500">{deltaBadge(city.price_mult_bps)}</p>
                </div>

                <div title="Multiplicador efetivo do aluguel (mercado + eventos ativos + sazonalidade)">
                  <p className="text-[10px] text-slate-500">Aluguel</p>
                  <p className={`font-bold ${multColor(city.effective_rent_mult_bps)}`}>
                    {formatMultiplierBps(city.effective_rent_mult_bps)}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {deltaBadge(city.effective_rent_mult_bps)}
                  </p>
                </div>

                <div title="Multiplicador do imposto trimestral (IPTU) nesta cidade. Acima de 1,00x encarece o imposto.">
                  <p className="text-[10px] text-slate-500">IPTU</p>
                  <p className={`font-bold ${multColor(city.iptu_mult_bps, true)}`}>
                    {formatMultiplierBps(city.iptu_mult_bps)}
                  </p>
                  <p className="text-[10px] text-slate-500">{deltaBadge(city.iptu_mult_bps)}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
