import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Flame,
  ChevronDown,
  ChevronUp,
  Coins,
  Landmark,
  LogOut,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import type { PersistedMatch } from '../hooks/useGameSession';
import type { Action, GameSnapshot } from '../lib/engine';
import { formatBRL, SEASON_LABELS } from '../lib/format';

interface HudHeaderProps {
  snapshot: GameSnapshot;
  matchMeta: PersistedMatch;
  bankOpen: boolean;
  bankPrefillReais: string | null;
  onToggleBank: () => void;
  onAction: (action: Action) => boolean;
  onLeave: () => void;
  onOpenLeaderboard: () => void;
  onOpenTutorial: () => void;
}

const GOAL_CENTS = 50_000_000;
const BANKRUPTCY_CENTS = 30_000_000;

export function HudHeader({
  snapshot,
  matchMeta,
  bankOpen,
  bankPrefillReais,
  onToggleBank,
  onAction,
  onLeave,
  onOpenLeaderboard,
  onOpenTutorial,
}: HudHeaderProps) {
  const [amountReais, setAmountReais] = useState('50000');

  useEffect(() => {
    if (bankPrefillReais) {
      setAmountReais(bankPrefillReais);
    }
  }, [bankPrefillReais]);

  const isActive = snapshot.status === 'active';
  const isEndless = snapshot.mode === 'rush_5m' || snapshot.total_cycles === 0;
  const goalCents = snapshot.target_net_worth_cents ?? (isEndless ? 500_000_000 : GOAL_CENTS);
  const year = Math.floor((snapshot.cycle - 1) / 4) + 1;
  const quarter = ((snapshot.cycle - 1) % 4) + 1;
  const progressPct = isEndless
    ? Math.max(0, Math.min(100, Math.round((snapshot.net_worth_cents / goalCents) * 100)))
    : Math.min(100, Math.round((snapshot.cycle / snapshot.total_cycles) * 100));

  const deltaFromGoal = snapshot.net_worth_cents - goalCents;
  const nearBankruptcy = snapshot.net_worth_cents < BANKRUPTCY_CENTS + 6_000_000;

  const estInflation = snapshot.cash_cents > 0 ? Math.floor((snapshot.cash_cents * 100) / 10_000) : 0;
  const interestBps = snapshot.credit_tight ? 280 : 140;
  const estInterest =
    snapshot.debt_cents > 0 ? Math.floor((snapshot.debt_cents * interestBps) / 10_000) : 0;
  const estRent = snapshot.properties
    .filter((p) => p.status === 'rented')
    .reduce((acc, p) => acc + p.estimated_rent_cents, 0);
  const estIptu = snapshot.properties.reduce((acc, p) => acc + p.estimated_iptu_cents, 0);
  const estNetFlow = estRent - estIptu - estInterest - estInflation;

  const availableCredit = Math.max(0, snapshot.max_allowed_debt_cents - snapshot.debt_cents);
  const parsedCents = Math.max(0, Math.round((Number(amountReais.replace(',', '.')) || 0) * 100));

  const handleBorrow = (cents: number) => {
    if (cents <= 0) return;
    onAction({ type: 'borrow', amount_cents: cents });
  };

  const handleRepay = (cents: number) => {
    if (cents <= 0) return;
    onAction({ type: 'repay', amount_cents: cents });
  };

  return (
    <header className="rounded-2xl border border-slate-800 bg-slate-900/95 shadow-xl overflow-hidden">
      <div className="px-4 py-3 sm:px-5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-bold text-white inline-flex items-center gap-1.5">
                {isEndless && <Flame className="h-4 w-4 text-rose-400" />}
                {isEndless
                  ? `Trimestre ${snapshot.cycle} • Meta R$ 5M`
                  : `Trimestre ${snapshot.cycle}/${snapshot.total_cycles}`}
              </span>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
                Ano {year} • T{quarter}
              </span>
              <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-xs text-slate-300">
                {SEASON_LABELS[snapshot.season]}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                  matchMeta.mode === 'rush_5m'
                    ? 'bg-rose-500/15 text-rose-300 border border-rose-500/35'
                    : matchMeta.isDemo
                      ? 'bg-slate-800 text-slate-300'
                      : matchMeta.mode === 'daily'
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {matchMeta.mode === 'rush_5m'
                  ? matchMeta.isDemo
                    ? 'Demo 5M'
                    : 'Corrida 5M'
                  : matchMeta.isDemo
                    ? 'Demo'
                    : matchMeta.mode === 'daily'
                      ? 'Diário'
                      : 'Ranqueado'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 w-48 sm:w-60 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isEndless ? 'bg-gradient-to-r from-amber-400 to-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {isEndless && (
                <span className="text-[10px] font-bold text-rose-300">{progressPct}%</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleBank}
            disabled={!isActive}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              bankOpen
                ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                : 'border-sky-500/40 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
            }`}
          >
            <Landmark className="h-3.5 w-3.5 text-sky-400" />
            <span>Crédito</span>
            {availableCredit > 0 && (
              <span className="rounded bg-sky-500/25 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                +{formatBRL(availableCredit)}
              </span>
            )}
            {bankOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {isActive && (
            <button
              type="button"
              onClick={() => onAction({ type: 'advance_cycle' })}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] px-4 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/15 transition cursor-pointer"
            >
              Avançar Trimestre
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLeaderboard}
            title="Abrir Ranking Oficial"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 transition cursor-pointer"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">Ranking</span>
          </button>

          <button
            type="button"
            onClick={onOpenTutorial}
            title="Abrir Guia Interativo"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Guia</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            title="Voltar ao Lobby"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-400 hover:text-white hover:border-slate-700 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lobby</span>
          </button>
        </div>
      </div>

      {/* KPIs compactos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
            <span>Patrimônio Líquido</span>
            <Coins className="h-3.5 w-3.5 text-slate-500" />
          </div>
          <p
            className={`mt-0.5 text-lg sm:text-xl font-bold tracking-tight ${
              nearBankruptcy ? 'text-rose-400' : 'text-white'
            }`}
          >
            {formatBRL(snapshot.net_worth_cents)}
          </p>
          <p
            className={`mt-0.5 text-[11px] flex items-center gap-1 ${
              nearBankruptcy
                ? 'text-rose-300 font-semibold'
                : deltaFromGoal >= 0
                  ? 'text-emerald-400'
                  : 'text-amber-300'
            }`}
          >
            {deltaFromGoal >= 0 ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {nearBankruptcy
              ? 'Perto da falência (< R$ 300k)'
              : isEndless
                ? deltaFromGoal >= 0
                  ? 'Meta de R$ 5M atingida!'
                  : `Faltam ${formatBRL(-deltaFromGoal)} p/ R$ 5M`
                : `${deltaFromGoal >= 0 ? '+' : ''}${formatBRL(deltaFromGoal)} vs meta`}
          </p>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
            <span>Caixa Livre</span>
            <Wallet className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-emerald-400">
            {formatBRL(snapshot.cash_cents)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Inflação 1%: <span className="text-amber-300 font-medium">-{formatBRL(estInflation)}</span>
          </p>
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
            <span>Dívida / Crédito</span>
            <Landmark className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <p
            className={`mt-0.5 text-lg sm:text-xl font-bold tracking-tight ${
              snapshot.debt_cents > 0 ? 'text-rose-300' : 'text-slate-200'
            }`}
          >
            {formatBRL(snapshot.debt_cents)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
            <span className="text-sky-300 font-medium">Disp. {formatBRL(availableCredit)}</span>
            <span>•</span>
            <strong className={snapshot.credit_tight ? 'text-rose-400' : 'text-slate-300'}>
              {snapshot.credit_tight ? '2,8% APERTO' : '1,4%/trim'}
            </strong>
          </p>
          {isActive && snapshot.debt_cents > 0 && snapshot.cash_cents > 0 && (
            <button
              type="button"
              onClick={() => handleRepay(Math.min(snapshot.debt_cents, snapshot.cash_cents))}
              className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2 py-0.5 text-[11px] font-bold text-emerald-200 transition cursor-pointer"
            >
              {snapshot.cash_cents >= snapshot.debt_cents
                ? `Quitar tudo (${formatBRL(snapshot.debt_cents)})`
                : `Amortizar caixa (${formatBRL(snapshot.cash_cents)})`}
            </button>
          )}
        </div>

        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
            <span>Fluxo Est. / Trim</span>
            <span className="text-[11px] normal-case text-slate-500">
              {snapshot.properties.length} {snapshot.properties.length === 1 ? 'imóvel' : 'imóveis'}
            </span>
          </div>
          <p
            className={`mt-0.5 text-lg sm:text-xl font-bold tracking-tight ${
              estNetFlow >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {estNetFlow >= 0 ? '+' : ''}
            {formatBRL(estNetFlow)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400 truncate">
            Alug. {formatBRL(estRent)} • IPTU -{formatBRL(estIptu)}
            {estInterest > 0 ? ` • Jur. -${formatBRL(estInterest)}` : ''}
          </p>
        </div>
      </div>

      {bankOpen && isActive && (
        <div className="border-t border-slate-800 bg-slate-950/90 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Landmark className="h-4 w-4 text-sky-400" />
                Linha de Crédito Imobiliário
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Teto de 60% do Patrimônio ({formatBRL(snapshot.max_allowed_debt_cents)}). Disponível
                para saque: <strong className="text-sky-300">{formatBRL(availableCredit)}</strong> •
                Taxa atual:{' '}
                <strong className={snapshot.credit_tight ? 'text-rose-400' : 'text-slate-200'}>
                  {snapshot.credit_tight ? '2,80%/trim (Aperto)' : '1,40%/trim'}
                </strong>
                .
              </p>
            </div>
            <div className="text-xs text-slate-400">
              Juros no próximo fechamento:{' '}
              <strong className="text-rose-300">-{formatBRL(estInterest)}</strong>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-4">
              <label htmlFor="bank-amount" className="block text-[11px] font-medium text-slate-400 mb-1">
                Valor da operação (R$)
              </label>
              <input
                id="bank-amount"
                type="number"
                min={1000}
                step={5000}
                value={amountReais}
                onChange={(e) => setAmountReais(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={parsedCents <= 0 || parsedCents > availableCredit}
                onClick={() => handleBorrow(parsedCents)}
                className="flex-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 px-3 py-2 text-xs font-bold text-slate-950 transition cursor-pointer"
              >
                Pegar Empréstimo
              </button>
              <button
                type="button"
                disabled={availableCredit < 5_000_000}
                onClick={() => handleBorrow(5_000_000)}
                className="rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-40 px-2.5 py-2 text-xs font-semibold text-sky-200 transition cursor-pointer"
              >
                +50k
              </button>
              <button
                type="button"
                disabled={availableCredit <= 0}
                onClick={() => handleBorrow(availableCredit)}
                className="rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 disabled:opacity-40 px-2.5 py-2 text-xs font-semibold text-sky-200 transition cursor-pointer"
              >
                Máx
              </button>
            </div>

            <div className="md:col-span-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={
                  parsedCents <= 0 ||
                  snapshot.debt_cents <= 0 ||
                  parsedCents > snapshot.debt_cents ||
                  parsedCents > snapshot.cash_cents
                }
                onClick={() => handleRepay(parsedCents)}
                className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 px-3 py-2 text-xs font-bold text-emerald-200 transition cursor-pointer"
              >
                Amortizar
              </button>
              <button
                type="button"
                disabled={snapshot.debt_cents <= 0 || snapshot.cash_cents <= 0}
                onClick={() =>
                  handleRepay(Math.min(snapshot.debt_cents, snapshot.cash_cents))
                }
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-40 px-2.5 py-2 text-xs font-semibold text-emerald-200 transition cursor-pointer"
              >
                Quitar Máx
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
