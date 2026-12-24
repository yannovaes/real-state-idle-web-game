import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import type { CycleHistoryPoint } from '../hooks/useGameSession';
import type { CityId } from '../lib/engine';
import { CITY_LABELS } from '../lib/format';

interface AnalyticsPanelProps {
  history: CycleHistoryPoint[];
  defaultOpen?: boolean;
  collapsible?: boolean;
}

const CITY_COLORS: Record<CityId, string> = {
  universitaria: '#38bdf8',
  metropole: '#a78bfa',
  suburbio: '#34d399',
  rural_agro: '#fbbf24',
  litoral: '#fb7185',
};

const CITY_IDS: CityId[] = [
  'universitaria',
  'metropole',
  'suburbio',
  'rural_agro',
  'litoral',
];

function formatCompactReais(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(2).replace('.', ',')}M`;
  }
  return `R$ ${Math.round(value / 1_000)}k`;
}

function formatFullReais(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function AnalyticsPanel({
  history,
  defaultOpen = false,
  collapsible = true,
}: AnalyticsPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<'wealth' | 'cities'>('wealth');

  const cityChartData = history.map((h) => ({
    cycle: h.cycle,
    universitaria: h.cities.universitaria,
    metropole: h.cities.metropole,
    suburbio: h.cities.suburbio,
    rural_agro: h.cities.rural_agro,
    litoral: h.cities.litoral,
  }));

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Gráficos da Partida</h2>
          <span className="text-xs text-slate-500">({history.length} trimestres registrados)</span>
        </div>

        <div className="flex items-center gap-2">
          {open && (
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('wealth')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                  tab === 'wealth'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Patrimônio
              </button>
              <button
                type="button"
                onClick={() => setTab('cities')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                  tab === 'cities'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                5 Cidades (Preço)
              </button>
            </div>
          )}

          {collapsible && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              {open ? (
                <>
                  Ocultar <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Expandir <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-800/80 px-3 py-4 sm:px-5">
          {history.length < 2 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Avance pelo menos 1 trimestre para visualizar a curva de evolução.
            </p>
          ) : tab === 'wealth' ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="cycle"
                    tickFormatter={(v) => `T${v}`}
                    stroke="#64748b"
                    fontSize={11}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactReais(Number(v))}
                    stroke="#64748b"
                    fontSize={11}
                    width={64}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#020617',
                      border: '1px solid #334155',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    labelFormatter={(label) => `Trimestre ${label}`}
                    formatter={(value: unknown, name: unknown) => [
                      formatFullReais(Number(value ?? 0)),
                      String(name ?? ''),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <ReferenceLine
                    y={500_000}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{ value: 'Meta 500k', fill: '#34d399', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <ReferenceLine
                    y={300_000}
                    stroke="#f43f5e"
                    strokeDasharray="4 4"
                    label={{ value: 'Falência 300k', fill: '#fb7185', fontSize: 10, position: 'insideBottomRight' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="netWorth"
                    name="Patrimônio Líquido"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#netWorthGrad)"
                  />
                  <Line
                    type="monotone"
                    dataKey="realEstate"
                    name="Imóveis"
                    stroke="#38bdf8"
                    strokeWidth={1.75}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="cash"
                    name="Caixa"
                    stroke="#fbbf24"
                    strokeWidth={1.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="debt"
                    name="Dívida"
                    stroke="#fb7185"
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cityChartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="cycle"
                    tickFormatter={(v) => `T${v}`}
                    stroke="#64748b"
                    fontSize={11}
                  />
                  <YAxis
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => `${Number(v).toFixed(2).replace('.', ',')}x`}
                    stroke="#64748b"
                    fontSize={11}
                    width={52}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#020617',
                      border: '1px solid #334155',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    labelFormatter={(label) => `Trimestre ${label}`}
                    formatter={(value: unknown, name: unknown) => [
                      `${Number(value ?? 1).toFixed(2).replace('.', ',')}x`,
                      String(name ?? ''),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <ReferenceLine y={1} stroke="#64748b" strokeDasharray="4 4" />
                  {CITY_IDS.map((cityId) => (
                    <Line
                      key={cityId}
                      type="monotone"
                      dataKey={cityId}
                      name={CITY_LABELS[cityId]}
                      stroke={CITY_COLORS[cityId]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
