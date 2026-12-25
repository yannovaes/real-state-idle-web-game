import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  CheckSquare,
  Flame,
  Hammer,
  LayoutGrid,
  List,
  Minus,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Zap,
  X,
} from 'lucide-react';
import type {
  Action,
  CityView,
  FitTier,
  PropertyScale,
  PropertyStatus,
  PropertyView,
} from '../lib/engine';
import {
  CITY_LABELS,
  FIT_TIER_LABELS,
  formatBRL,
  formatPercentBps,
  getScaledPropertyName,
  PROPERTY_SCALE_META,
} from '../lib/format';

interface PortfolioPanelProps {
  cashCents: number;
  isActive: boolean;
  properties: PropertyView[];
  cities: CityView[];
  highlightedPropId: number | null;
  onAction: (action: Action) => boolean;
}

type SortKey = 'alerts' | 'value' | 'return' | 'condition' | 'acquired';

const FIT_BADGE: Record<FitTier, string> = {
  ideal: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
  medium: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  bad: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
};

const SCALE_BADGE: Record<PropertyScale, string> = {
  standard: 'border-slate-700 bg-slate-800/80 text-slate-300',
  medium: 'border-sky-500/45 bg-sky-500/15 text-sky-200',
  large: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
};

const STATUS_LABEL: Record<PropertyStatus, { text: string; cls: string }> = {
  rented: { text: 'Alugado', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  vacant: { text: 'Vago', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
};

function conditionBarColor(cond: number): string {
  if (cond >= 85) return 'bg-emerald-500';
  if (cond > 60) return 'bg-sky-400';
  if (cond > 40) return 'bg-amber-400';
  return 'bg-rose-500';
}

function conditionTextColor(cond: number): string {
  if (cond >= 85) return 'text-emerald-300';
  if (cond > 60) return 'text-sky-300';
  if (cond > 40) return 'text-amber-300';
  return 'text-rose-400';
}

function conditionZoneLabel(cond: number): string {
  if (cond >= 85) return 'Exemplar';
  if (cond <= 40) return 'Risco judicial';
  if (cond <= 60) return 'Risco de multa';
  return 'Regular';
}

function calcRenovationCost(
  basePriceCents: number,
  scale: PropertyScale,
  current: number,
  target: number,
): number {
  if (target <= current) return 0;
  const meta = PROPERTY_SCALE_META[scale ?? 'standard'];
  const raw = Math.floor((basePriceCents * meta.multiplier * (target - current) * 35) / 10_000);
  return Math.floor((raw * (10_000 - meta.renoDiscountBps)) / 10_000);
}

function propAlertPriority(p: PropertyView): number {
  let score = 0;
  if (p.pending_offer_price_cents !== null) score += 1_000;
  if (p.condition <= 40) score += 500;
  else if (p.condition <= 60) score += 250;
  if (p.status === 'vacant') score += 100;
  return score;
}

function propNetReturn(p: PropertyView): number {
  return p.status === 'rented'
    ? p.estimated_rent_cents - p.estimated_iptu_cents
    : -p.estimated_iptu_cents;
}

export function PortfolioPanel({
  cashCents,
  isActive,
  properties,
  cities,
  highlightedPropId,
  onAction,
}: PortfolioPanelProps) {
  const [compactMode, setCompactMode] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortKey>('alerts');
  const [openRenoPropId, setOpenRenoPropId] = useState<number | null>(null);
  const [customTarget, setCustomTarget] = useState<number>(100);
  const [confirmLiquidateId, setConfirmLiquidateId] = useState<number | null>(null);

  // Estado da Reforma em Lote
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchTarget, setBatchTarget] = useState<number>(85);

  const sortedProperties = useMemo(() => {
    const copy = [...properties];
    copy.sort((a, b) => {
      switch (sortBy) {
        case 'alerts': {
          const diff = propAlertPriority(b) - propAlertPriority(a);
          if (diff !== 0) return diff;
          return b.market_value_cents - a.market_value_cents;
        }
        case 'value':
          return b.market_value_cents - a.market_value_cents;
        case 'return':
          return propNetReturn(b) - propNetReturn(a);
        case 'condition':
          return a.condition - b.condition || b.market_value_cents - a.market_value_cents;
        case 'acquired':
        default:
          return a.id - b.id;
      }
    });
    return copy;
  }, [properties, sortBy]);

  if (properties.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-8 text-center text-xs text-slate-400">
        Sua carteira está vazia. Compre imóveis na aba <strong>Mercado</strong> para gerar renda e
        se proteger da inflação de 1%/trimestre.
      </div>
    );
  }

  const cityById = new Map(cities.map((c) => [c.id, c]));
  const renovatableProps = properties.filter((p) => p.condition < 100);
  const renovatableIdSet = new Set(renovatableProps.map((p) => p.id));

  const activeSelectedIds = selectedIds.filter((id) => renovatableIdSet.has(id));
  const activeSelectedSet = new Set(activeSelectedIds);

  const selectedProps = renovatableProps.filter((p) => activeSelectedSet.has(p.id));
  const minBatchSlider =
    selectedProps.length > 0
      ? Math.min(100, Math.min(...selectedProps.map((p) => p.condition)) + 1)
      : renovatableProps.length > 0
        ? Math.min(100, Math.min(...renovatableProps.map((p) => p.condition)) + 1)
        : 100;
  const effectiveBatchTarget = Math.min(100, Math.max(minBatchSlider, batchTarget));

  const batchItems = selectedProps
    .filter((p) => p.condition < effectiveBatchTarget)
    .map((p) => {
      const city = cityById.get(p.city);
      const cost = city
        ? calcRenovationCost(city.base_price_cents, p.scale, p.condition, effectiveBatchTarget)
        : 0;
      return { prop: p, cost };
    });

  const batchTotalCost = batchItems.reduce((sum, item) => sum + item.cost, 0);
  const canExecuteBatch = isActive && batchItems.length > 0 && cashCents >= batchTotalCost;

  const below85Count = renovatableProps.filter((p) => p.condition < 85).length;
  const riskCount = renovatableProps.filter((p) => p.condition <= 60).length;

  const toggleSelectProp = (propId: number) => {
    setSelectedIds((prev) =>
      prev.includes(propId) ? prev.filter((id) => id !== propId) : [...prev, propId],
    );
  };

  const selectAllRenovatable = () => {
    if (activeSelectedIds.length === renovatableProps.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(renovatableProps.map((p) => p.id));
    }
  };

  const selectBelowThreshold = (maxExclusive: number, suggestedTarget: number) => {
    const ids = renovatableProps.filter((p) => p.condition < maxExclusive).map((p) => p.id);
    setSelectedIds(ids);
    if (ids.length > 0) {
      setBatchTarget(suggestedTarget);
    }
  };

  const executeBatchRenovation = () => {
    if (!canExecuteBatch) return;
    for (const item of batchItems) {
      const ok = onAction({
        type: 'renovate',
        prop_id: item.prop.id,
        target_condition: effectiveBatchTarget,
      });
      if (!ok) break;
    }
    setSelectedIds([]);
  };

  const toggleCustomReno = (prop: PropertyView) => {
    if (openRenoPropId === prop.id) {
      setOpenRenoPropId(null);
      return;
    }
    const suggested = prop.condition < 61 ? 61 : Math.min(100, prop.condition + 10);
    setCustomTarget(Math.max(prop.condition + 1, suggested));
    setOpenRenoPropId(prop.id);
  };

  const handleLiquidate = (propId: number) => {
    const ok = onAction({ type: 'liquidate', prop_id: propId });
    if (ok) {
      setConfirmLiquidateId(null);
      setOpenRenoPropId((cur) => (cur === propId ? null : cur));
    }
  };

  return (
    <div className="space-y-3">
      {/* Barra superior: Reforma em Lote + Ordenação + Alternador Compacto/Detalhado */}
      <section
        aria-label="Controles da carteira"
        className="rounded-xl border border-slate-800 bg-slate-950/90 p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {renovatableProps.length > 0 ? (
              <>
                <Hammer className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-bold text-white mr-1">
                  Reforma em Lote ({activeSelectedIds.length}/{renovatableProps.length})
                </span>
                <button
                  type="button"
                  disabled={!isActive}
                  onClick={selectAllRenovatable}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-40 ${
                    activeSelectedIds.length === renovatableProps.length &&
                    renovatableProps.length > 0
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {activeSelectedIds.length === renovatableProps.length ? 'Desmarcar' : 'Todos'}
                </button>

                {below85Count > 0 && (
                  <button
                    type="button"
                    disabled={!isActive}
                    onClick={() => selectBelowThreshold(85, 85)}
                    className="rounded-md border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-40 px-2 py-1 text-[11px] font-semibold text-emerald-200 transition cursor-pointer"
                  >
                    &lt; 85% ({below85Count})
                  </button>
                )}

                {riskCount > 0 && (
                  <button
                    type="button"
                    disabled={!isActive}
                    onClick={() => selectBelowThreshold(61, 65)}
                    className="rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-40 px-2 py-1 text-[11px] font-semibold text-amber-200 transition cursor-pointer"
                  >
                    ≤ 60% ({riskCount})
                  </button>
                )}

                {activeSelectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="rounded-md border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[11px] text-slate-400 hover:text-white transition cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
              </>
            ) : (
              <span className="text-xs text-emerald-300 font-medium">
                Todos os imóveis estão em 100% de condição
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <span className="sr-only">Ordenar carteira</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-200 focus:border-sky-500 focus:outline-none cursor-pointer"
              >
                <option value="alerts">Ordenar: Alertas primeiro</option>
                <option value="value">Ordenar: Maior valor</option>
                <option value="return">Ordenar: Maior retorno</option>
                <option value="condition">Ordenar: Pior condição</option>
                <option value="acquired">Ordenar: Ordem de compra</option>
              </select>
            </label>

            <div
              role="group"
              aria-label="Visualização da carteira"
              className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setCompactMode(false)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition cursor-pointer ${
                  !compactMode ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Detalhado
              </button>
              <button
                type="button"
                onClick={() => setCompactMode(true)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition cursor-pointer ${
                  compactMode ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <List className="h-3 w-3" />
                Compacto
              </button>
            </div>
          </div>
        </div>

        {activeSelectedIds.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300">
                Alvo do lote: <strong className="text-white">{effectiveBatchTarget}%</strong>{' '}
                <span className="text-slate-400">({conditionZoneLabel(effectiveBatchTarget)})</span>
              </span>

              <div className="flex items-center gap-1.5">
                {[65, 85, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBatchTarget(preset)}
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                      effectiveBatchTarget === preset
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBatchTarget(Math.max(minBatchSlider, effectiveBatchTarget - 5))}
                disabled={effectiveBatchTarget <= minBatchSlider}
                className="rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-2 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                -5%
              </button>
              <button
                type="button"
                aria-label="Diminuir 1% no lote"
                onClick={() => setBatchTarget(Math.max(minBatchSlider, effectiveBatchTarget - 1))}
                disabled={effectiveBatchTarget <= minBatchSlider}
                className="rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 p-1 text-slate-200 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <input
                type="range"
                aria-label="Condição alvo da reforma em lote"
                min={minBatchSlider}
                max={100}
                value={effectiveBatchTarget}
                onChange={(e) => setBatchTarget(Number(e.target.value))}
                className="flex-1 accent-emerald-400 cursor-pointer"
              />

              <button
                type="button"
                aria-label="Aumentar 1% no lote"
                onClick={() => setBatchTarget(Math.min(100, effectiveBatchTarget + 1))}
                disabled={effectiveBatchTarget >= 100}
                className="rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 p-1 text-slate-200 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBatchTarget(Math.min(100, effectiveBatchTarget + 5))}
                disabled={effectiveBatchTarget >= 100}
                className="rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-2 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                +5%
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {batchItems.length === 0
                  ? 'Todos os imóveis selecionados já estão nesse nível ou acima.'
                  : `${batchItems.length} ${batchItems.length === 1 ? 'imóvel será reformado' : 'imóveis serão reformados'}.`}
              </span>

              <button
                type="button"
                disabled={!canExecuteBatch}
                onClick={executeBatchRenovation}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer disabled:cursor-not-allowed"
              >
                <Hammer className="h-3.5 w-3.5" />
                {batchItems.length === 0
                  ? 'Nada para reformar'
                  : cashCents >= batchTotalCost
                    ? `Reformar ${batchItems.length} p/ ${effectiveBatchTarget}% (${formatBRL(batchTotalCost)})`
                    : `Faltam ${formatBRL(batchTotalCost - cashCents)}`}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Lista de imóveis */}
      <div className={compactMode ? 'space-y-1.5' : 'space-y-3'}>
        {sortedProperties.map((prop) => {
          const city = cityById.get(prop.city);
          const scaleMeta = PROPERTY_SCALE_META[prop.scale ?? 'standard'];
          const displayName = getScaledPropertyName(prop.prop_type, prop.scale);
          const statusInfo = STATUS_LABEL[prop.status];
          const marketGainCents = prop.market_value_cents - prop.purchase_price_cents;
          const marketGainBps =
            prop.purchase_price_cents > 0
              ? Math.round((marketGainCents * 10_000) / prop.purchase_price_cents)
              : 0;

          const netTrimCents = propNetReturn(prop);
          const potentialNetTrimCents = prop.estimated_rent_cents - prop.estimated_iptu_cents;
          const netYieldBps =
            prop.purchase_price_cents > 0
              ? Math.round((potentialNetTrimCents * 10_000) / prop.purchase_price_cents)
              : 0;

          const isSelected = activeSelectedSet.has(prop.id);
          const canSelect = prop.condition < 100;

          const canReno100 = prop.condition < 100 && cashCents >= prop.renovate_to_100_cost_cents;
          const quickTarget = 65;
          const showQuickReno = prop.condition < quickTarget && city !== undefined;
          const quickRenoCost = showQuickReno
            ? calcRenovationCost(city.base_price_cents, prop.scale, prop.condition, quickTarget)
            : 0;
          const canQuickReno = showQuickReno && cashCents >= quickRenoCost;

          const isCustomOpen =
            openRenoPropId === prop.id && prop.condition < 100 && city !== undefined;
          const minTarget = Math.min(100, prop.condition + 1);
          const clampedTarget = Math.min(100, Math.max(minTarget, customTarget));
          const customCost =
            isCustomOpen && city
              ? calcRenovationCost(city.base_price_cents, prop.scale, prop.condition, clampedTarget)
              : 0;
          const canCustomReno =
            isCustomOpen && clampedTarget > prop.condition && cashCents >= customCost;

          const pendingGross = prop.pending_offer_price_cents;
          const pendingNet =
            pendingGross !== null
              ? pendingGross - Math.floor((pendingGross * 500) / 10_000)
              : null;
          const pendingProfit =
            pendingNet !== null ? pendingNet - prop.purchase_price_cents : null;

          const isHighlighted = highlightedPropId === prop.id;
          const isConfirmingLiquidate = confirmLiquidateId === prop.id;

          const applyRenovation = (target: number) => {
            const ok = onAction({
              type: 'renovate',
              prop_id: prop.id,
              target_condition: target,
            });
            if (ok) {
              setOpenRenoPropId(null);
            }
          };

          const cardTone = isHighlighted
            ? 'ring-2 ring-amber-400 border-amber-400 bg-amber-500/10'
            : isSelected
              ? 'border-emerald-400/70 bg-emerald-950/20'
              : pendingGross !== null
                ? 'border-sky-500/60 bg-sky-950/20'
                : prop.lawsuit_prob_bps > 0
                  ? 'border-rose-500/45 bg-rose-950/15'
                  : prop.scale === 'large'
                    ? 'border-amber-500/35 bg-slate-950/85'
                    : prop.scale === 'medium'
                      ? 'border-sky-500/30 bg-slate-950/80'
                      : 'border-slate-800 bg-slate-950/75';

          const offerBanner =
            pendingGross !== null && pendingNet !== null && pendingProfit !== null ? (
              <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-sky-200">
                    Proposta espontânea: {formatBRL(pendingGross)} (líquido após 5% corretagem:{' '}
                    <span className="text-white">{formatBRL(pendingNet)}</span>)
                  </p>
                  <p className="text-[11px] text-sky-200/80">
                    Resultado vs preço pago:{' '}
                    <strong className={pendingProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      {pendingProfit >= 0 ? '+' : ''}
                      {formatBRL(pendingProfit)}
                    </strong>{' '}
                    • Válida somente neste trimestre.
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
                    Vender ({formatBRL(pendingNet)})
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
            ) : null;

          const liquidateControl = isConfirmingLiquidate ? (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/50 px-2 py-1 text-[11px]">
              <span className="text-rose-200 font-semibold">
                Liquidar agora por {formatBRL(prop.liquidate_net_cents)}?
              </span>
              <button
                type="button"
                disabled={!isActive}
                onClick={() => handleLiquidate(prop.id)}
                className="rounded bg-rose-500 hover:bg-rose-400 px-2 py-0.5 font-bold text-slate-950 cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmLiquidateId(null)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!isActive}
              onClick={() => setConfirmLiquidateId(prop.id)}
              title="Venda imediata no mesmo cálculo do leilão judicial: -25% de deságio + 5% de corretagem (71,25% do valor de mercado)"
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Flame className="h-3 w-3 text-rose-400" />
              Liquidar ({formatBRL(prop.liquidate_net_cents)})
            </button>
          );

          const customDrawer = isCustomOpen ? (
            <div className="rounded-xl border border-sky-500/35 bg-slate-900/95 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-300">
                  Reforma sob medida:{' '}
                  <strong className="text-white">
                    {prop.condition}% → {clampedTarget}%
                  </strong>{' '}
                  <span className="text-sky-300">(+{clampedTarget - prop.condition} pts)</span>
                  {scaleMeta.renoDiscountBps > 0 && (
                    <span className="ml-1.5 text-emerald-300">
                      (-{scaleMeta.renoDiscountBps / 100}% escala)
                    </span>
                  )}
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                  Alvo: {conditionZoneLabel(clampedTarget)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCustomTarget(Math.max(minTarget, clampedTarget - 5))}
                  disabled={clampedTarget <= minTarget}
                  className="rounded-md border border-slate-700 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 px-2 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                >
                  -5%
                </button>
                <button
                  type="button"
                  aria-label="Diminuir 1 ponto"
                  onClick={() => setCustomTarget(Math.max(minTarget, clampedTarget - 1))}
                  disabled={clampedTarget <= minTarget}
                  className="rounded-md border border-slate-700 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 p-1 text-slate-200 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                <input
                  type="range"
                  aria-label="Condição alvo da reforma"
                  min={minTarget}
                  max={100}
                  value={clampedTarget}
                  onChange={(e) => setCustomTarget(Number(e.target.value))}
                  className="flex-1 accent-sky-400 cursor-pointer"
                />

                <button
                  type="button"
                  aria-label="Aumentar 1 ponto"
                  onClick={() => setCustomTarget(Math.min(100, clampedTarget + 1))}
                  disabled={clampedTarget >= 100}
                  className="rounded-md border border-slate-700 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 p-1 text-slate-200 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCustomTarget(Math.min(100, clampedTarget + 5))}
                  disabled={clampedTarget >= 100}
                  className="rounded-md border border-slate-700 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 px-2 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
                >
                  +5%
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {[41, 61, 85].map((mark) =>
                    mark > prop.condition ? (
                      <button
                        key={mark}
                        type="button"
                        onClick={() => setCustomTarget(mark)}
                        className={`rounded border px-2 py-0.5 font-medium transition cursor-pointer ${
                          clampedTarget === mark
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                        }`}
                      >
                        {mark === 41
                          ? '41% (sem processo)'
                          : mark === 61
                            ? '61% (sem multa)'
                            : '85% (exemplar)'}
                      </button>
                    ) : null,
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!isActive || !canCustomReno}
                    onClick={() => applyRenovation(clampedTarget)}
                    className="rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    {canCustomReno
                      ? `Reformar p/ ${clampedTarget}% (${formatBRL(customCost)})`
                      : `Faltam ${formatBRL(customCost - cashCents)}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenRenoPropId(null)}
                    aria-label="Fechar reforma sob medida"
                    className="rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : null;

          /* ==================== MODO COMPACTO ==================== */
          if (compactMode) {
            return (
              <article
                id={`prop-${prop.id}`}
                key={prop.id}
                className={`rounded-xl border px-3 py-2 space-y-2 transition-all duration-200 ${cardTone}`}
              >
                {offerBanner}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {canSelect ? (
                      <button
                        type="button"
                        disabled={!isActive}
                        onClick={() => toggleSelectProp(prop.id)}
                        aria-label={`Selecionar imóvel #${prop.id}`}
                        className={`transition cursor-pointer disabled:opacity-40 ${
                          isSelected ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    ) : (
                      <span className="w-4" />
                    )}

                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-300">
                      #{prop.id}
                    </span>
                    <span className="font-bold text-white truncate">{displayName}</span>
                    {prop.scale !== 'standard' && (
                      <span
                        title={`${scaleMeta.label}: +${scaleMeta.rentBonusBps / 100}% aluguel, -${scaleMeta.renoDiscountBps / 100}% reforma, ${scaleMeta.leaveChancePct}% saída inquilino`}
                        className={`rounded border px-1 py-0.5 text-[10px] font-bold ${SCALE_BADGE[prop.scale]}`}
                      >
                        {scaleMeta.shortLabel}
                      </span>
                    )}
                    <span className="text-slate-400">• {CITY_LABELS[prop.city]}</span>
                    <span
                      title={`Fit demográfico (${(prop.fit_bps / 10_000).toFixed(2).replace('.', ',')}x no aluguel): afeta aluguel, reocupação, chance de oferta espontânea e prioridade no leilão forçado.`}
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${FIT_BADGE[prop.fit_tier]}`}
                    >
                      {FIT_TIER_LABELS[prop.fit_tier]}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusInfo.cls}`}
                    >
                      {statusInfo.text}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      title={`Retorno líquido por trimestre (Aluguel ${formatBRL(prop.estimated_rent_cents)} − IPTU ${formatBRL(prop.estimated_iptu_cents)})`}
                      className={`font-bold ${
                        netTrimCents >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {netTrimCents >= 0 ? '+' : ''}
                      {formatBRL(netTrimCents)}/t
                    </span>

                    <span
                      title={`Valor atual de mercado: ${formatBRL(prop.market_value_cents)} (pago ${formatBRL(prop.purchase_price_cents)})`}
                      className={`text-[11px] font-semibold ${
                        marketGainCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatPercentBps(marketGainBps, true)}
                    </span>

                    <span
                      title={`Condição física: ${prop.condition}% (${conditionZoneLabel(prop.condition)})`}
                      className={`inline-flex items-center gap-1 font-bold ${conditionTextColor(prop.condition)}`}
                    >
                      {prop.lawsuit_prob_bps > 0 && (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      {prop.condition}%
                    </span>

                    <div className="flex items-center gap-1">
                      {prop.condition < 100 && (
                        <button
                          type="button"
                          disabled={!isActive || !canReno100}
                          onClick={() => applyRenovation(100)}
                          title={`Reformar p/ 100% (${formatBRL(prop.renovate_to_100_cost_cents)})`}
                          className="rounded-md border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 px-2 py-1 text-[11px] font-semibold text-emerald-200 cursor-pointer disabled:cursor-not-allowed"
                        >
                          100%
                        </button>
                      )}
                      {prop.condition < 100 && city && (
                        <button
                          type="button"
                          disabled={!isActive}
                          onClick={() => toggleCustomReno(prop)}
                          title="Reforma sob medida"
                          className={`rounded-md border px-1.5 py-1 text-[11px] font-semibold cursor-pointer ${
                            isCustomOpen
                              ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          ±%
                        </button>
                      )}
                      {liquidateControl}
                    </div>
                  </div>
                </div>
                {customDrawer}
              </article>
            );
          }

          /* ==================== MODO DETALHADO ==================== */
          return (
            <article
              id={`prop-${prop.id}`}
              key={prop.id}
              className={`rounded-xl border p-3.5 space-y-2.5 transition-all duration-300 ${cardTone}`}
            >
              {offerBanner}

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {canSelect && (
                    <button
                      type="button"
                      disabled={!isActive}
                      onClick={() => toggleSelectProp(prop.id)}
                      aria-label={
                        isSelected
                          ? `Remover imóvel #${prop.id} da reforma em lote`
                          : `Selecionar imóvel #${prop.id} para reforma em lote`
                      }
                      className={`mt-0.5 transition cursor-pointer disabled:opacity-40 ${
                        isSelected ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono font-bold text-slate-300">
                        #{prop.id}
                      </span>
                      <h3 className="text-sm font-bold text-white">{displayName}</h3>
                      {prop.scale !== 'standard' && (
                        <span
                          title={`Economia de escala (${scaleMeta.label}): +${scaleMeta.rentBonusBps / 100}% aluguel, -${scaleMeta.renoDiscountBps / 100}% reforma e ${scaleMeta.leaveChancePct}% chance de saída de inquilino/trim.`}
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold cursor-help ${SCALE_BADGE[prop.scale]}`}
                        >
                          {scaleMeta.label}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">• {CITY_LABELS[prop.city]}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>
                        Comprado no T{prop.acquired_cycle} por {formatBRL(prop.purchase_price_cents)}
                      </span>
                      <span>•</span>
                      <span title="Probabilidade por trimestre de receber proposta espontânea de compra (influenciada por Fit, Condição, preço da cidade e porte)">
                        Chance de oferta:{' '}
                        <strong className="text-slate-300">
                          {formatPercentBps(prop.offer_chance_bps)}/trim
                        </strong>
                      </span>
                      {prop.small_exit_bonus && (
                        <span
                          title="Este imóvel representa menos de 5% do seu patrimônio líquido e recebe +15% de chance de proposta espontânea para facilitar a migração para portes maiores."
                          className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 cursor-help"
                        >
                          <Zap className="h-2.5 w-2.5" />
                          Giro rápido (+15%)
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    title={`Fit demográfico (${(prop.fit_bps / 10_000).toFixed(2).replace('.', ',')}x no aluguel): afeta aluguel, reocupação quando vago, chance de oferta espontânea e prioridade no leilão forçado.`}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-help ${FIT_BADGE[prop.fit_tier]}`}
                  >
                    {FIT_TIER_LABELS[prop.fit_tier]}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusInfo.cls}`}
                  >
                    {statusInfo.text}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg bg-slate-900/80 border border-slate-800/80 p-2.5 text-xs">
                <div>
                  <p className="text-[10px] text-slate-500">Retorno Líquido / Trim</p>
                  <p
                    className={`font-bold ${
                      netTrimCents >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {netTrimCents >= 0 ? '+' : ''}
                    {formatBRL(netTrimCents)}{' '}
                    {prop.status === 'rented' && (
                      <span className="text-[10px] font-normal text-emerald-400/80">
                        ({formatPercentBps(netYieldBps)})
                      </span>
                    )}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {prop.status === 'rented'
                      ? `Aluguel ${formatBRL(prop.estimated_rent_cents)} − IPTU ${formatBRL(prop.estimated_iptu_cents)}`
                      : `Vago • IPTU −${formatBRL(prop.estimated_iptu_cents)} (pot. +${formatBRL(potentialNetTrimCents)})`}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">Valor de Mercado</p>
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
                    {formatPercentBps(marketGainBps, true)} vs compra
                  </p>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>Condição física</span>
                    <span className={conditionTextColor(prop.condition)}>
                      {conditionZoneLabel(prop.condition)}
                    </span>
                  </div>
                  <p className="font-bold text-white">
                    {prop.condition}%{' '}
                    {city && (
                      <span className="text-[10px] font-normal text-slate-500">
                        (desgaste -{city.wear_per_cycle}%/t)
                      </span>
                    )}
                  </p>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${conditionBarColor(prop.condition)}`}
                      style={{ width: `${prop.condition}%` }}
                    />
                  </div>
                </div>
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  {prop.condition < 100 && (
                    <button
                      type="button"
                      disabled={!isActive || !canReno100}
                      onClick={() => applyRenovation(100)}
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
                      onClick={() => applyRenovation(quickTarget)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      {quickTarget}% ({formatBRL(quickRenoCost)})
                    </button>
                  )}
                  {prop.condition < 100 && city && (
                    <button
                      type="button"
                      disabled={!isActive}
                      onClick={() => toggleCustomReno(prop)}
                      title="Escolher condição alvo exata"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                        isCustomOpen
                          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      ±%
                    </button>
                  )}
                </div>

                {liquidateControl}
              </div>

              {customDrawer}
            </article>
          );
        })}
      </div>
    </div>
  );
}
