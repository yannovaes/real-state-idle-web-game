import { Clock, Newspaper, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { ActiveEffect, ForecastView, Reliability } from '../lib/engine';
import { CITY_LABELS, formatPercentBps } from '../lib/format';

interface NewsPanelProps {
  cycle: number;
  forecasts: ForecastView[];
  effects: ActiveEffect[];
}

const RELIABILITY_STYLES: Record<Reliability, { label: string; cls: string }> = {
  rumor: {
    label: 'Boato',
    cls: 'border-slate-700 bg-slate-800 text-slate-300',
  },
  trend: {
    label: 'Tendência',
    cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  alert: {
    label: 'Alerta',
    cls: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  },
};

export function NewsPanel({ cycle, forecasts, effects }: NewsPanelProps) {
  const sortedForecasts = [...forecasts].sort((a, b) => a.resolve_cycle - b.resolve_cycle);

  return (
    <aside className="space-y-3 lg:sticky lg:top-4">
      <section className="rounded-2xl border border-amber-500/25 bg-slate-900 p-4 space-y-3 shadow-lg">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-amber-400" />
            Jornal de Previsões
          </h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
            {sortedForecasts.length} {sortedForecasts.length === 1 ? 'ativa' : 'ativas'}
          </span>
        </div>

        {sortedForecasts.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Nenhuma previsão pendente nos trimestres finais.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {sortedForecasts.map((f) => {
              const rel = RELIABILITY_STYLES[f.reliability];
              const turnsLeft = Math.max(0, f.resolve_cycle - cycle);
              const cityLabel = f.target_city ? CITY_LABELS[f.target_city] : 'Global (5 cidades)';

              return (
                <li
                  key={f.id}
                  className={`rounded-xl border p-3 space-y-2 ${
                    f.positive
                      ? 'border-emerald-500/30 bg-emerald-500/8'
                      : 'border-rose-500/30 bg-rose-500/8'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5 leading-snug">
                      {f.positive ? (
                        <TrendingUp className="h-4 w-4 text-emerald-400 shrink-0" />
                      ) : (
                        <TrendingDown className="h-4 w-4 text-rose-400 shrink-0" />
                      )}
                      {f.label}
                    </p>
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rel.cls}`}
                    >
                      {rel.label} {formatPercentBps(f.prob_bps)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>
                      Alvo: <strong className="text-white">{cityLabel}</strong>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        turnsLeft === 0 ? 'text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      <Clock className="h-3 w-3 shrink-0" />
                      {turnsLeft === 0
                        ? 'Resolve agora'
                        : `Em ${turnsLeft} ${turnsLeft === 1 ? 'trim.' : 'trims.'}`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {effects.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-purple-400" />
            Efeitos em Vigor ({effects.length})
          </h2>
          <ul className="space-y-2">
            {effects.map((e, idx) => (
              <li
                key={`${e.label}-${e.city ?? 'global'}-${idx}`}
                className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">{e.label}</span>
                  <span className="text-[11px] text-purple-300 font-semibold">
                    {e.remaining_cycles} {e.remaining_cycles === 1 ? 'trim.' : 'trims.'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-400">
                  <span>{e.city ? CITY_LABELS[e.city] : 'Global'}</span>
                  {e.rent_delta_bps !== 0 && (
                    <span className={e.rent_delta_bps > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      Aluguel {formatPercentBps(e.rent_delta_bps, true)}
                    </span>
                  )}
                  {e.iptu_delta_bps !== 0 && (
                    <span className={e.iptu_delta_bps < 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      IPTU {formatPercentBps(e.iptu_delta_bps, true)}
                    </span>
                  )}
                  {e.vacancy_extra_bps !== 0 && (
                    <span className={e.vacancy_extra_bps < 0 ? 'text-emerald-300' : 'text-amber-300'}>
                      {e.vacancy_extra_bps <= -10_000
                        ? 'Vacância zero'
                        : `Vacância ${formatPercentBps(e.vacancy_extra_bps, true)}`}
                    </span>
                  )}
                  {e.doubles_interest && (
                    <span className="text-rose-300 font-semibold">Juros 2x (2,8%/trim)</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
