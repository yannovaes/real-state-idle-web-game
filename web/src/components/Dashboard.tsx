import { useEffect, useState } from 'react';
import { AlertTriangle, Building2, ShoppingBag } from 'lucide-react';
import type {
  CycleHistoryPoint,
  LastCycleTransition,
  PersistedMatch,
  SubmissionState,
} from '../hooks/useGameSession';
import type { Action, GameSnapshot } from '../lib/engine';
import { AnalyticsPanel } from './AnalyticsPanel';
import { CitiesStrip } from './CitiesStrip';
import { HudHeader } from './HudHeader';
import { MarketPanel } from './MarketPanel';
import { NewsPanel } from './NewsPanel';
import { PortfolioPanel } from './PortfolioPanel';
import { PostMatchReport } from './PostMatchReport';
import { TopAlertsBar } from './TopAlertsBar';

interface DashboardProps {
  snapshot: GameSnapshot;
  matchMeta: PersistedMatch;
  history: CycleHistoryPoint[];
  lastTransition: LastCycleTransition | null;
  actionError: string | null;
  submission: SubmissionState;
  onAction: (action: Action) => boolean;
  onClearError: () => void;
  onRetrySubmit: () => void;
  onOpenLeaderboard: () => void;
  onOpenTutorial: () => void;
  onLeave: () => void;
}

export function Dashboard({
  snapshot,
  matchMeta,
  history,
  lastTransition,
  actionError,
  submission,
  onAction,
  onClearError,
  onRetrySubmit,
  onOpenLeaderboard,
  onOpenTutorial,
  onLeave,
}: DashboardProps) {
  const [activeTab, setActiveTab] = useState<'market' | 'portfolio'>('market');
  const [highlightedPropId, setHighlightedPropId] = useState<number | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [bankPrefillReais, setBankPrefillReais] = useState<string | null>(null);

  const isActive = snapshot.status === 'active';
  const availableCredit = Math.max(0, snapshot.max_allowed_debt_cents - snapshot.debt_cents);
  const availableOffersCount = snapshot.offers.filter((o) => !o.sold).length;

  const portfolioAlertsCount = snapshot.properties.filter(
    (p) =>
      p.pending_offer_price_cents !== null ||
      p.condition <= 60 ||
      p.status === 'vacant',
  ).length;

  useEffect(() => {
    if (highlightedPropId === null) return;
    const timer = window.setTimeout(() => setHighlightedPropId(null), 2600);
    return () => window.clearTimeout(timer);
  }, [highlightedPropId]);

  const handleFocusProperty = (propId: number) => {
    setActiveTab('portfolio');
    setHighlightedPropId(propId);
    window.setTimeout(() => {
      const el = document.getElementById(`prop-${propId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleRequestCredit = (shortfallCents: number) => {
    const roundedReais = Math.ceil(shortfallCents / 100_000) * 1000;
    const cappedCents = Math.min(availableCredit, Math.max(shortfallCents, roundedReais * 100));
    setBankPrefillReais(String(Math.ceil(cappedCents / 100)));
    setBankOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 px-3 py-3 sm:px-6 sm:py-5">
      <div className="mx-auto max-w-7xl space-y-3.5">
        <HudHeader
          snapshot={snapshot}
          matchMeta={matchMeta}
          bankOpen={bankOpen}
          bankPrefillReais={bankPrefillReais}
          onToggleBank={() => setBankOpen((v) => !v)}
          onAction={onAction}
          onLeave={onLeave}
          onOpenLeaderboard={onOpenLeaderboard}
          onOpenTutorial={onOpenTutorial}
        />

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm text-rose-200 flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              {actionError}
            </span>
            <button
              type="button"
              onClick={onClearError}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Central de Acontecimentos e Alertas sempre no topo */}
        <TopAlertsBar
          cycle={snapshot.cycle}
          isActive={isActive}
          properties={snapshot.properties}
          events={snapshot.last_cycle_events}
          transition={lastTransition}
          onFocusProperty={handleFocusProperty}
        />

        {!isActive && (
          <PostMatchReport
            snapshot={snapshot}
            matchMeta={matchMeta}
            history={history}
            submission={submission}
            onRetrySubmit={onRetrySubmit}
            onOpenLeaderboard={onOpenLeaderboard}
            onLeave={onLeave}
          />
        )}

        <CitiesStrip
          cities={snapshot.cities}
          forecasts={snapshot.active_forecasts}
          effects={snapshot.active_effects}
        />

        {/* Grid principal: Abas Mercado/Carteira à esquerda + Previsões limpas na lateral */}
        <div className="grid gap-4 lg:grid-cols-12 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900 p-3.5 sm:p-4 space-y-4">
            <div
              role="tablist"
              aria-label="Seções operacionais"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'market'}
                onClick={() => setActiveTab('market')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 px-3 text-xs sm:text-sm font-bold transition cursor-pointer ${
                  activeTab === 'market'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Mercado</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    activeTab === 'market'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {availableOffersCount}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'portfolio'}
                onClick={() => setActiveTab('portfolio')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 px-3 text-xs sm:text-sm font-bold transition cursor-pointer ${
                  activeTab === 'portfolio'
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Building2 className="h-4 w-4" />
                <span>Carteira ({snapshot.properties.length})</span>
                {portfolioAlertsCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      activeTab === 'portfolio'
                        ? 'bg-slate-950/25 text-slate-950'
                        : 'bg-rose-500/25 text-rose-300'
                    }`}
                  >
                    {portfolioAlertsCount} {portfolioAlertsCount === 1 ? 'alerta' : 'alertas'}
                  </span>
                )}
              </button>
            </div>

            {activeTab === 'market' ? (
              <MarketPanel
                cycle={snapshot.cycle}
                cashCents={snapshot.cash_cents}
                netWorthCents={snapshot.net_worth_cents}
                availableCreditCents={availableCredit}
                creditTight={snapshot.credit_tight}
                isActive={isActive}
                offers={snapshot.offers}
                cities={snapshot.cities}
                onAction={onAction}
                onRequestCredit={handleRequestCredit}
              />
            ) : (
              <PortfolioPanel
                cashCents={snapshot.cash_cents}
                isActive={isActive}
                properties={snapshot.properties}
                cities={snapshot.cities}
                highlightedPropId={highlightedPropId}
                onAction={onAction}
              />
            )}
          </div>

          <div className="lg:col-span-4">
            <NewsPanel
              cycle={snapshot.cycle}
              forecasts={snapshot.active_forecasts}
              effects={snapshot.active_effects}
            />
          </div>
        </div>

        {isActive && <AnalyticsPanel history={history} defaultOpen={false} collapsible />}
      </div>
    </main>
  );
}
