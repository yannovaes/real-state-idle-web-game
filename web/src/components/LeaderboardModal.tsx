import { useCallback, useEffect, useState } from 'react';
import { Calendar, Flame, Medal, RefreshCw, Trophy, X } from 'lucide-react';
import { api, ApiError, type LeaderboardEntry } from '../lib/api';
import type { GameMode, GameStatus } from '../lib/engine';
import { formatBRL, formatErrorMessage } from '../lib/format';

interface LeaderboardModalProps {
  open: boolean;
  initialMode?: GameMode;
  currentUsername?: string | null;
  onClose: () => void;
}

const OUTCOME_BADGE: Record<GameStatus, { label: string; cls: string }> = {
  won: { label: 'Vitória', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  lost: { label: 'Derrota', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  bankrupt: { label: 'Falência', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  active: { label: 'Ativa', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
};

function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function LeaderboardModal({
  open,
  initialMode = 'standard',
  currentUsername,
  onClose,
}: LeaderboardModalProps) {
  const [mode, setMode] = useState<GameMode>(initialMode);
  const [date, setDate] = useState<string>(() => todayUtcIso());
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [resolvedDate, setResolvedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [initialMode, open]);

  const fetchBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getLeaderboard(mode, mode === 'daily' ? date : undefined, 50);
      setEntries(res.entries);
      setResolvedDate(res.challenge_date);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(formatErrorMessage(err.code));
      } else {
        setError('Não foi possível carregar o ranking agora.');
      }
    } finally {
      setLoading(false);
    }
  }, [date, mode]);

  useEffect(() => {
    if (!open) return;
    void fetchBoard();
  }, [fetchBoard, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ranking Global"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white leading-tight">Ranking Oficial</h2>
              <p className="text-xs text-slate-400">
                100% validado por replay determinístico no servidor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ranking"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controles */}
        <div className="px-5 py-3 border-b border-slate-800/80 bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('standard')}
              className={`rounded-md px-3 py-1.5 font-semibold transition cursor-pointer ${
                mode === 'standard'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Global (Standard)
            </button>
            <button
              type="button"
              onClick={() => setMode('daily')}
              className={`rounded-md px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                mode === 'daily'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Desafio Diário
            </button>
            <button
              type="button"
              onClick={() => setMode('rush_5m')}
              className={`rounded-md px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                mode === 'rush_5m'
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Corrida 5M
            </button>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'daily' && (
              <input
                type="date"
                aria-label="Data do desafio diário"
                value={date}
                max={todayUtcIso()}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchBoard()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>

        {/* Tabela */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-center text-xs text-rose-200">
              {error}
            </div>
          ) : loading && entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">Carregando ranking...</div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {mode === 'daily'
                ? `Nenhuma partida registrada no Desafio Diário de ${resolvedDate ?? date}.`
                : mode === 'rush_5m'
                  ? 'Nenhuma vitória na Corrida 5M ainda. Seja o primeiro a atingir R$ 5.000.000!'
                  : 'Nenhuma partida registrada ainda. Seja o primeiro a entrar no placar!'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Jogador</th>
                  <th className="py-2 pr-3 text-right">Patrimônio Final</th>
                  <th className="py-2 pr-3 text-center">Ciclo</th>
                  <th className="py-2 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {entries.map((row) => {
                  const isMe = currentUsername && row.username === currentUsername;
                  const badge = OUTCOME_BADGE[row.outcome];
                  return (
                    <tr
                      key={row.score_id}
                      className={isMe ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'}
                    >
                      <td className="py-2.5 pr-3 font-bold text-slate-300">
                        {row.rank <= 3 ? (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              row.rank === 1
                                ? 'text-amber-400'
                                : row.rank === 2
                                  ? 'text-slate-200'
                                  : 'text-orange-400'
                            }`}
                          >
                            <Medal className="h-3.5 w-3.5" />
                            {row.rank}
                          </span>
                        ) : (
                          row.rank
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold text-white">{row.username}</span>
                        {row.is_guest && (
                          <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                            Visitante
                          </span>
                        )}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            Você
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold text-emerald-300">
                        {formatBRL(row.final_net_worth_cents)}
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-center ${
                          mode === 'rush_5m' ? 'font-bold text-rose-300' : 'text-slate-400'
                        }`}
                      >
                        T{row.final_cycle}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
