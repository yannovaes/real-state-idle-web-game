import {
  AlertTriangle,
  Bell,
  Flame,
  Gavel,
  ShieldAlert,
  Tag,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type { LastCycleTransition } from '../hooks/useGameSession';
import type { CycleEvent, PropertyView } from '../lib/engine';
import { CITY_LABELS, formatBRL, getScaledPropertyName } from '../lib/format';

interface TopAlertsBarProps {
  cycle: number;
  isActive: boolean;
  properties: PropertyView[];
  events: CycleEvent[];
  transition: LastCycleTransition | null;
  onFocusProperty: (propId: number) => void;
}

function shortPropLabel(prop: {
  id: number;
  prop_type: PropertyView['prop_type'];
  city: PropertyView['city'];
  scale?: PropertyView['scale'];
}): string {
  return `#${prop.id} ${getScaledPropertyName(prop.prop_type, prop.scale ?? 'standard')} (${CITY_LABELS[prop.city]})`;
}

export function TopAlertsBar({
  cycle,
  isActive,
  properties,
  events,
  transition,
  onFocusProperty,
}: TopAlertsBarProps) {
  const propsById = new Map(properties.map((p) => [p.id, p]));

  // 1. Alertas acionáveis da carteira atual
  const pendingProposals = properties.filter((p) => p.pending_offer_price_cents !== null);
  const criticalCond = properties.filter((p) => p.condition <= 40);
  const warningCond = properties.filter((p) => p.condition > 40 && p.condition <= 60);
  const vacantProps = properties.filter((p) => p.status === 'vacant');

  // 2. Ocorrências do último fechamento (evita duplicar caso a engine já emita category === 'vacancy')
  const hasEngineVacancy = events.some((e) => e.category === 'vacancy');
  const vacatedFallback = hasEngineVacancy ? [] : (transition?.vacated ?? []);
  const reRentedList = transition?.reRented ?? [];
  const hasEngineAuction = events.some((e) => e.category === 'auction');
  const auctionFallback = hasEngineAuction ? [] : (transition?.removedByCycle ?? []);

  const hasHappened =
    events.length > 0 ||
    vacatedFallback.length > 0 ||
    reRentedList.length > 0 ||
    auctionFallback.length > 0;

  const hasActionable =
    isActive &&
    (pendingProposals.length > 0 ||
      criticalCond.length > 0 ||
      warningCond.length > 0 ||
      vacantProps.length > 0);

  if (!hasHappened && !hasActionable) {
    return null;
  }

  return (
    <section
      aria-label="Central de acontecimentos e alertas"
      className="rounded-2xl border border-slate-800 bg-slate-900/95 p-3.5 sm:p-4 space-y-3 shadow-lg"
    >
      {/* Bloco A: O que ACONTECEU no fechamento do trimestre */}
      {hasHappened && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5 text-amber-400" />
              Aconteceu na virada para o T{cycle}
            </h2>
            <span className="text-[11px] text-slate-500">Clique no imóvel para abrir na carteira</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {/* Perda de inquilino (fallback via diff até/se não vier da engine) */}
            {vacatedFallback.map((p) => (
              <button
                key={`vac-${p.id}`}
                type="button"
                onClick={() => onFocusProperty(p.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs text-amber-100 transition cursor-pointer text-left"
              >
                <UserMinus className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>
                  <strong>Perdeu inquilino:</strong> {shortPropLabel(p)}
                </span>
              </button>
            ))}

            {/* Novo inquilino */}
            {reRentedList.map((p) => (
              <button
                key={`rented-${p.id}`}
                type="button"
                onClick={() => onFocusProperty(p.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs text-emerald-100 transition cursor-pointer text-left"
              >
                <UserPlus className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>
                  <strong>Alugado novamente:</strong> {shortPropLabel(p)}
                </span>
              </button>
            ))}

            {/* Leilão (fallback se não vier evento explícito) */}
            {auctionFallback.map((p) => (
              <div
                key={`auc-${p.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1.5 text-xs text-rose-100"
              >
                <Gavel className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>
                  <strong>Leilão forçado:</strong> {shortPropLabel(p)}
                </span>
              </div>
            ))}

            {/* Eventos vindos diretamente da engine */}
            {events.map((ev, idx) => {
              const linkedProp = ev.prop_id != null ? propsById.get(ev.prop_id) : undefined;
              const isDanger =
                ev.category === 'lawsuit' ||
                ev.category === 'auction' ||
                ev.category === 'fine';
              const isVacancy = ev.category === 'vacancy';
              const isSurprise = ev.category === 'surprise';
              const isPositive = ev.amount_cents > 0 || (ev.category === 'forecast' && !isDanger);

              const baseCls = isDanger
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25'
                : isVacancy
                  ? 'border-amber-500/45 bg-amber-500/12 text-amber-100 hover:bg-amber-500/20'
                  : isSurprise
                    ? 'border-purple-500/40 bg-purple-500/12 text-purple-100 hover:bg-purple-500/20'
                    : isPositive
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20'
                      : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800';

              const content = (
                <>
                  {isDanger ? (
                    <Gavel className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  ) : isVacancy ? (
                    <UserMinus className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <Flame className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  )}
                  <span>
                    {ev.prop_id != null && (
                      <strong className="mr-1">
                        {linkedProp ? shortPropLabel(linkedProp) : `Imóvel #${ev.prop_id}`} —
                      </strong>
                    )}
                    {ev.description}
                    {ev.prop_id == null && ev.city && (
                      <span className="text-slate-300"> ({CITY_LABELS[ev.city]})</span>
                    )}
                  </span>
                  {ev.amount_cents !== 0 && (
                    <strong
                      className={`ml-1 shrink-0 ${
                        ev.amount_cents > 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {ev.amount_cents > 0 ? '+' : ''}
                      {formatBRL(ev.amount_cents)}
                    </strong>
                  )}
                </>
              );

              if (linkedProp) {
                return (
                  <button
                    key={`ev-${ev.cycle}-${idx}`}
                    type="button"
                    onClick={() => onFocusProperty(linkedProp.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition cursor-pointer text-left ${baseCls}`}
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div
                  key={`ev-${ev.cycle}-${idx}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs text-left ${baseCls}`}
                >
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bloco B: Atenção imediata nos imóveis da carteira */}
      {hasActionable && (
        <div className={hasHappened ? 'pt-2.5 border-t border-slate-800/80 space-y-2' : 'space-y-2'}>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
            Atenção nos Imóveis Agora
          </h2>

          <div className="flex flex-wrap gap-2">
            {/* Propostas de compra pendentes */}
            {pendingProposals.map((p) => {
              const gross = p.pending_offer_price_cents ?? 0;
              const net = gross - Math.floor((gross * 500) / 10_000);
              return (
                <button
                  key={`prop-offer-${p.id}`}
                  type="button"
                  onClick={() => onFocusProperty(p.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1.5 text-xs text-sky-100 transition cursor-pointer"
                >
                  <Tag className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  <span>
                    <strong>Proposta expira hoje:</strong> {shortPropLabel(p)} • líq.{' '}
                    <strong>{formatBRL(net)}</strong>
                  </span>
                </button>
              );
            })}

            {/* Condição <= 50% (risco judicial) */}
            {criticalCond.map((p) => (
              <button
                key={`crit-${p.id}`}
                type="button"
                onClick={() => onFocusProperty(p.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 px-2.5 py-1.5 text-xs text-rose-100 transition cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>
                  <strong>≤ 40% ({p.condition}%):</strong> {shortPropLabel(p)}
                  {p.lawsuit_prob_bps > 0 ? ' • risco judicial' : ''}
                </span>
              </button>
            ))}

            {/* Condição 51% a 60% (risco de multa fiscal) */}
            {warningCond.map((p) => (
              <button
                key={`warn-${p.id}`}
                type="button"
                onClick={() => onFocusProperty(p.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs text-amber-100 transition cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>
                  <strong>≤ 60% ({p.condition}%):</strong> {shortPropLabel(p)} • risco de multa
                </span>
              </button>
            ))}

            {/* Imóveis vagos */}
            {vacantProps.map((p) => (
              <button
                key={`vacant-now-${p.id}`}
                type="button"
                onClick={() => onFocusProperty(p.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 hover:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 transition cursor-pointer"
              >
                <UserMinus className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>
                  <strong>Vago:</strong> {shortPropLabel(p)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
