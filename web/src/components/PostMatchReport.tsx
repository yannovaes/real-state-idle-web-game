import { CheckCircle2, Flame, RotateCcw, ShieldAlert, Trophy } from 'lucide-react';
import type { CycleHistoryPoint, PersistedMatch, SubmissionState } from '../hooks/useGameSession';
import type { GameSnapshot } from '../lib/engine';
import { formatBRL } from '../lib/format';
import { AnalyticsPanel } from './AnalyticsPanel';

interface PostMatchReportProps {
  snapshot: GameSnapshot;
  matchMeta: PersistedMatch;
  history: CycleHistoryPoint[];
  submission: SubmissionState;
  onRetrySubmit: () => void;
  onOpenLeaderboard: () => void;
  onLeave: () => void;
}

const INITIAL_CENTS = 50_000_000;

export function PostMatchReport({
  snapshot,
  matchMeta,
  history,
  submission,
  onRetrySubmit,
  onOpenLeaderboard,
  onLeave,
}: PostMatchReportProps) {
  const isRush = snapshot.mode === 'rush_5m';
  const roiPct = ((snapshot.net_worth_cents - INITIAL_CENTS) / INITIAL_CENTS) * 100;
  const yearsLabel = (snapshot.cycle / 4).toFixed(1).replace('.', ',');
  const s = snapshot.stats;

  const headline =
    snapshot.status === 'won'
      ? isRush
        ? `Vitória na Corrida 5M — R$ 5.000.000 atingidos em ${snapshot.cycle} trimestres (${yearsLabel} anos)`
        : 'Vitória — Meta de 10 anos atingida'
      : snapshot.status === 'bankrupt'
        ? `Falência no Trimestre ${snapshot.cycle} — Abaixo de R$ 300.000`
        : isRush
          ? `Limite atingido no Trimestre ${snapshot.cycle} — Meta de R$ 5.000.000 não alcançada`
          : 'Derrota — Meta de R$ 500.000 não alcançada';

  return (
    <section
      className={`rounded-2xl border p-5 space-y-5 ${
        snapshot.status === 'won'
          ? isRush
            ? 'border-rose-500/45 bg-rose-950/20'
            : 'border-emerald-500/40 bg-emerald-950/20'
          : 'border-rose-500/40 bg-rose-950/20'
      }`}
    >
      {/* Topo */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-300">{headline}</p>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white flex items-center gap-2">
              {isRush && snapshot.status === 'won' ? (
                <Flame className="h-6 w-6 text-rose-400" />
              ) : (
                <Trophy
                  className={`h-6 w-6 ${
                    snapshot.status === 'won' ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
              )}
              {isRush && snapshot.status === 'won'
                ? `${snapshot.cycle} Trimestres`
                : formatBRL(snapshot.net_worth_cents)}
            </h2>

            {isRush && snapshot.status === 'won' && (
              <span className="rounded-md bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                {formatBRL(snapshot.net_worth_cents)}
              </span>
            )}

            <span
              className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                roiPct >= 0
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {roiPct >= 0 ? '+' : ''}
              {roiPct.toFixed(1).replace('.', ',')}% real
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-4 py-2.5 text-sm font-bold text-amber-200 transition cursor-pointer"
          >
            <Trophy className="h-4 w-4" />
            Ver Ranking
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Nova Partida
          </button>
        </div>
      </div>

      {/* Status de validação anti-cheat */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
        {matchMeta.isDemo ? (
          <span className="text-slate-300">
            Modo Demo Offline: placar local (entre como Visitante ou Conta no Lobby para registrar no
            ranking).
          </span>
        ) : submission.status === 'submitting' ? (
          <span className="text-amber-300 font-medium">
            Re-simulando suas {matchMeta.actions.length} ações no servidor e salvando no ranking...
          </span>
        ) : submission.status === 'submitted' ? (
          <span className="inline-flex items-center gap-2 text-emerald-300 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {matchMeta.mode === 'rush_5m' && snapshot.status !== 'won'
              ? 'Replay validado pelo servidor (somente vitórias ≥ R$ 5M entram no ranking da Corrida 5M).'
              : `Replay validado bit a bit pelo servidor e registrado no ranking ${
                  matchMeta.mode === 'daily'
                    ? 'do Desafio Diário'
                    : matchMeta.mode === 'rush_5m'
                      ? 'da Corrida 5M'
                      : 'Global'
                }!`}
          </span>
        ) : submission.status === 'error' ? (
          <>
            <span className="inline-flex items-center gap-2 text-rose-200">
              <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
              {submission.message}
            </span>
            {submission.canRetry && (
              <button
                type="button"
                onClick={onRetrySubmit}
                className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Reenviar Placar
              </button>
            )}
          </>
        ) : null}
        <span className="text-slate-500 font-mono">seed {snapshot.seed_hex}</span>
      </div>

      {/* Balanço financeiro completo */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
          <p className="text-slate-400">Aluguéis</p>
          <p className="font-bold text-emerald-400 mt-0.5">
            +{formatBRL(s.total_rent_collected_cents)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
          <p className="text-slate-400">IPTU Pago</p>
          <p className="font-bold text-rose-300 mt-0.5">-{formatBRL(s.total_iptu_paid_cents)}</p>
        </div>
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
          <p className="text-slate-400">Reformas</p>
          <p className="font-bold text-rose-300 mt-0.5">
            -{formatBRL(s.total_renovations_paid_cents)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
          <p className="text-slate-400">Inflação (1%/trim)</p>
          <p className="font-bold text-amber-300 mt-0.5">
            -{formatBRL(s.total_inflation_lost_cents)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
          <p className="text-slate-400">Juros Pagos</p>
          <p className="font-bold text-rose-300 mt-0.5">
            -{formatBRL(s.total_interest_paid_cents)}
          </p>
        </div>
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
          <p className="text-slate-400">Processos / Multas</p>
          <p className="font-bold text-rose-400 mt-0.5">
            -{formatBRL(s.total_lawsuits_paid_cents + s.total_fines_paid_cents)}
          </p>
        </div>
      </div>

      {/* Estatísticas operacionais */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs text-slate-300">
        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2.5 flex justify-between">
          <span className="text-slate-400">Compras / Vendas</span>
          <strong className="text-white">
            {s.properties_bought} / {s.properties_sold}
          </strong>
        </div>
        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2.5 flex justify-between">
          <span className="text-slate-400">Previsões (ok / falha)</span>
          <strong className="text-white">
            {s.forecasts_confirmed} / {s.forecasts_failed}
          </strong>
        </div>
        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2.5 flex justify-between">
          <span className="text-slate-400">Surpresas</span>
          <strong className="text-white">{s.surprises_triggered}</strong>
        </div>
        <div className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2.5 flex justify-between">
          <span className="text-slate-400">Processos / Leilões</span>
          <strong className="text-white">
            {s.lawsuits_count} / {s.forced_auctions_count}
          </strong>
        </div>
      </div>

      {/* Gráficos completos da run */}
      <AnalyticsPanel history={history} defaultOpen collapsible={false} />
    </section>
  );
}
