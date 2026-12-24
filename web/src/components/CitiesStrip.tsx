import { MapPin } from 'lucide-react';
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
  return 'text-slate-200';
}

export function CitiesStrip({ cities, forecasts, effects }: CitiesStripProps) {
  return (
    <section
      aria-label="Termômetro das cidades"
      className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
    >
      {cities.map((city) => {
        const cityForecasts = forecasts.filter(
          (f) => f.target_city === city.id || f.target_city === null,
        );
        const cityEffects = effects.filter((e) => e.city === city.id || e.city === null);
        const hasRisk = cityForecasts.some((f) => !f.positive);
        const hasBull = cityForecasts.some((f) => f.positive);

        return (
          <div
            key={city.id}
            className="rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 flex flex-col justify-between gap-1.5"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs font-bold text-white flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                {city.name}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {city.seasonal_rent_delta_bps !== 0 && (
                  <span
                    className={`rounded px-1 py-0.5 text-[10px] font-semibold ${
                      city.seasonal_rent_delta_bps > 0
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {formatPercentBps(city.seasonal_rent_delta_bps, true)}
                  </span>
                )}
                {cityEffects.length > 0 && (
                  <span className="rounded bg-purple-500/20 px-1 py-0.5 text-[10px] font-semibold text-purple-300">
                    {cityEffects.length}ef
                  </span>
                )}
                {hasBull && <span title="Previsão positiva" className="h-2 w-2 rounded-full bg-emerald-400" />}
                {hasRisk && <span title="Previsão de risco" className="h-2 w-2 rounded-full bg-rose-400" />}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] gap-2">
              <span className="text-slate-500">
                P <strong className={multColor(city.price_mult_bps)}>{formatMultiplierBps(city.price_mult_bps)}</strong>
              </span>
              <span className="text-slate-500">
                A <strong className={multColor(city.effective_rent_mult_bps)}>{formatMultiplierBps(city.effective_rent_mult_bps)}</strong>
              </span>
              <span className="text-slate-500">
                I <strong className={multColor(city.iptu_mult_bps, true)}>{formatMultiplierBps(city.iptu_mult_bps)}</strong>
              </span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
