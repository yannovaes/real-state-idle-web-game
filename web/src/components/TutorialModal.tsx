import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Hammer,
  Landmark,
  Layers,
  Radio,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { formatBRL } from '../lib/format';

interface TutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CITY_GUIDE = [
  {
    id: 'universitaria',
    name: 'Universitária',
    basePrice: 80_000,
    baseRent: 1_750,
    iptu: '0,70%',
    wear: 2,
    ideal: 'República / Studio (1,30×)',
    medium: ['Apto / Sala (1,00×)', 'Flat / Veraneio (0,90×)'],
    bad: ['Casa / Sobrado (0,70×)', 'Chácara / Galpão (0,60×)'],
    season: 'Férias T1–5 (-20% aluguel) • Volta às aulas T21–25 (+15%)',
    tip: 'Ticket acessível (R$ 80k) e yield consistente em Repúblicas. Imune a enchentes e secas.',
  },
  {
    id: 'metropole',
    name: 'Metrópole',
    basePrice: 110_000,
    baseRent: 3_150,
    iptu: '1,10%',
    wear: 2,
    ideal: 'Apto / Sala (1,35×)',
    medium: ['República / Studio (1,05×)', 'Flat / Veraneio (0,95×)'],
    bad: ['Casa / Sobrado (0,75×)', 'Chácara / Galpão (0,60×)'],
    season: 'Sem sazonalidade fixa • Alta incidência de Enchentes (45%–50%)',
    tip: 'Maior aluguel base do jogo (R$ 3.150) e maior IPTU (1,10%). Excelente para crescer rápido, mas exige olho no Jornal.',
  },
  {
    id: 'suburbio',
    name: 'Subúrbio',
    basePrice: 90_000,
    baseRent: 2_150,
    iptu: '0,65%',
    wear: 2,
    ideal: 'Casa / Sobrado (1,30×)',
    medium: ['Apto / Sala (0,95×)', 'Chácara / Galpão (0,90×)'],
    bad: ['República / Studio (0,65×)', 'Flat / Veraneio (0,60×)'],
    season: 'Sem sazonalidade fixa • Risco moderado de Enchente Severa (20%)',
    tip: 'Equilíbrio sólido entre preço, IPTU baixo (0,65%) e ótima valorização quando sai Nova Linha de Metrô/Rodovia.',
  },
  {
    id: 'rural_agro',
    name: 'Rural / Agro',
    basePrice: 70_000,
    baseRent: 1_400,
    iptu: '0,40%',
    wear: 2,
    ideal: 'Chácara / Galpão (1,30×)',
    medium: ['Casa / Sobrado (0,95×)', 'Flat / Veraneio (0,90×)'],
    bad: ['Apto / Sala (0,65×)', 'República / Studio (0,60×)'],
    season: 'Inverno (T21–30) dobra a chance de Seca Prolongada',
    tip: 'Menor preço base (R$ 70k) e menor IPTU do jogo (0,40%). Brilha com Safra Recorde (+55% aluguel), mas sofre na Seca (-55% aluguel por 4t).',
  },
  {
    id: 'litoral',
    name: 'Litoral',
    basePrice: 100_000,
    baseRent: 2_700,
    iptu: '0,95%',
    wear: 3,
    ideal: 'Flat / Veraneio (1,35×)',
    medium: ['Casa / Sobrado (1,05×)', 'Apto / Sala (0,95×)'],
    bad: ['República / Studio (0,75×)', 'Chácara / Galpão (0,60×)'],
    season: 'Verão T1–10 (+25% aluguel) • Inverno T21–30 (-20%) • Enchentes (35%–50%)',
    tip: 'Renda explosiva no Verão, mas a maresia desgasta -3 pts/trim (mais reformas) e o Inverno derruba o aluguel.',
  },
] as const;

const SCALES_TABLE = [
  {
    scale: 'Padrão (1×)',
    unlock: 'Desde o início',
    price: '1× base',
    rentBonus: 'Base (0%)',
    renoDiscount: '0%',
    leaveChance: '10%/trim',
    examples: 'República, Apto/Sala, Casa, Chácara, Flat',
  },
  {
    scale: 'Médio Porte (3×)',
    unlock: 'Patrimônio ≥ R$ 800k',
    price: '3× base',
    rentBonus: '+6% por real',
    renoDiscount: '-10% custo',
    leaveChance: '8%/trim',
    examples: 'Residencial, Conjunto Comercial, Condomínio, Centro Logístico, Pousada',
  },
  {
    scale: 'Grande Porte (8×)',
    unlock: 'Patrimônio ≥ R$ 2,2M',
    price: '8× base',
    rentBonus: '+12% por real',
    renoDiscount: '-20% custo',
    leaveChance: '6%/trim',
    examples: 'Prédio Univ., Torre Corporativa, Loteamento, Terminal Agro, Resort Boutique',
  },
] as const;

const FORECAST_CATALOG = [
  { name: 'Novo Curso (Med/Tech)', positive: true, target: 'Universitária', rel: 'Tendência (65%)', effect: '+25% preço, +35% aluguel' },
  { name: 'Nova Linha Metrô/Rodovia', positive: true, target: 'Metrópole ou Subúrbio', rel: 'Boato (40%) / Tend. (65%)', effect: '+50% preço, +20% aluguel' },
  { name: 'Safra Recorde / Porto', positive: true, target: 'Rural / Agro', rel: 'Tendência (65%)', effect: '+35% preço, +55% aluguel' },
  { name: 'Alta Temporada Estendida', positive: true, target: 'Litoral', rel: 'Alerta (85%)', effect: '+20% preço, +50% aluguel' },
  { name: 'Incentivo Fiscal (IPTU)', positive: true, target: 'Cidade aleatória', rel: 'Boato (40%)', effect: '-40% IPTU por 6 trimestres' },
  { name: 'Enchente Severa', positive: false, target: 'Metróp. 45% / Lit. 35% / Sub. 20%', rel: 'Tend. (65%) / Alerta (85%)', effect: '-10% preço, -25% condição nos imóveis da cidade (2× no Verão)' },
  { name: 'Seca Prolongada', positive: false, target: 'Rural / Agro', rel: 'Tend. (65%) / Alerta (85%)', effect: '-25% preço, -55% aluguel por 4 trimestres (2× no Inverno)' },
  { name: 'Aumento de IPTU', positive: false, target: 'Cidade aleatória', rel: 'Tendência (65%)', effect: '+80% IPTU por 8 trimestres' },
  { name: 'Queda de Infraestrutura', positive: false, target: 'Cidade aleatória', rel: 'Tendência (65%)', effect: '-20% preço, -30% aluguel, -10% condição' },
  { name: 'Aperto Monetário (Juros)', positive: false, target: 'Global (todas)', rel: 'Tendência (65%)', effect: '-18% preço global, juros sobem para 4,5%/trim por 5 trimestres' },
] as const;

const SURPRISE_CATALOG = [
  { name: 'Fundo Estrangeiro Compra Lotes', positive: true, effect: '+35% no preço de uma cidade aleatória' },
  { name: 'Empresa Âncora Instala Sede', positive: true, effect: '+30% aluguel e vacância ZERO por 3 trimestres na cidade' },
  { name: 'Verba Federal de Emergência', positive: true, effect: '+15% de condição física em todos os seus imóveis da cidade' },
  { name: 'Incêndio / Falha Estrutural', positive: false, effect: '-45% de condição em 1 imóvel aleatório da sua carteira' },
  { name: 'Multa Fiscal / Vistoria', positive: false, effect: 'Multa em caixa nos imóveis com condição crítica (≤ 40%)' },
  { name: 'Greve Local de Transportes', positive: false, effect: '-30% aluguel e +20% vacância por 3 trimestres na cidade' },
  { name: 'Enchente Relâmpago', positive: false, effect: '-30% de condição nos imóveis da cidade (Metrópole 50% / Litoral 50%)' },
  { name: 'Inadimplência em Massa', positive: false, effect: 'Parte dos inquilinos dá calote no aluguel deste trimestre' },
] as const;

const STEPS = [
  { id: 'overview', label: '1. Modos & Turno', icon: Trophy },
  { id: 'inflation', label: '2. Caixa & Taxas', icon: TrendingUp },
  { id: 'scales', label: '3. Portes & Giro', icon: Layers },
  { id: 'cities', label: '4. Cidades & Fit', icon: Building2 },
  { id: 'condition', label: '5. Condição & Processos', icon: Hammer },
  { id: 'forecasts', label: '6. Jornal & Surpresas', icon: Radio },
  { id: 'credit', label: '7. Crédito & Falência', icon: Landmark },
  { id: 'playbook', label: '8. Estratégia', icon: Compass },
] as const;

function calcLawsuitProbPct(cond: number): number {
  if (cond > 60) return 0;
  const deficit = (60 - cond) / 60;
  return Math.min(85, Math.round(deficit * deficit * 850) / 10);
}

export function TutorialModal({ isOpen, onClose }: TutorialModalProps) {
  const [stepIdx, setStepIdx] = useState(0);

  // Simuladores interativos
  const [simCashCycles, setSimCashCycles] = useState(12);
  const [simCond, setSimCond] = useState(50);
  const [simDebtK, setSimDebtK] = useState(300);
  const [simTightCredit, setSimTightCredit] = useState(false);

  if (!isOpen) return null;

  const step = STEPS[stepIdx];

  // Cálculos dos simuladores
  const cashAfterInflation = Math.round(500_000 * Math.pow(0.99, simCashCycles));
  const inflationLost = 500_000 - cashAfterInflation;
  const condLawsuitPct = calcLawsuitProbPct(simCond);
  const condPriceMult = 0.5 + 0.5 * (simCond / 100);
  const simRenoCost = Math.round(((100 - simCond) / 100) * 100_000 * 0.25);
  const debtRate = simTightCredit ? 0.045 : 0.014;
  const quarterlyInterest = Math.round(simDebtK * 1_000 * debtRate);
  const fiveCyclesInterest = quarterlyInterest * 5;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guia Completo do Imobiliário Idle"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-slate-700/90 bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4 bg-slate-900/95">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                Guia Completo — Imobiliário Idle
              </h2>
              <p className="text-xs text-slate-400">
                Manual completo de fórmulas, eventos, portes, simuladores e estratégias
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar guia"
            className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:text-white hover:border-slate-700 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navegação de capítulos */}
        <div className="border-b border-slate-800 bg-slate-950/70 px-4 py-2.5 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {STEPS.map((s, idx) => {
              const Icon = s.icon;
              const active = idx === stepIdx;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-sm text-slate-300 leading-relaxed">
          {/* 1. MODOS & TURNO */}
          {step.id === 'overview' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Objetivo, Modos de Jogo e Anatomia do Trimestre
                </h3>
                <p className="mt-1 text-slate-400">
                  Você começa toda partida com <strong className="text-white">R$ 500.000 em caixa</strong>,
                  zero dívida e nenhum imóvel. A cada turno (1 Trimestre), você pode comprar,
                  vender, reformar, aceitar propostas e gerenciar empréstimos livremente antes de
                  avançar o tempo.
                </p>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Trophy className="h-3.5 w-3.5" /> Padrão (40 Trimestres)
                  </p>
                  <p className="text-xs text-slate-300">
                    Dura 10 anos (40 turnos). Para vencer, feche o T40 acima de{' '}
                    <strong className="text-white">R$ 500.000</strong> após a{' '}
                    <strong className="text-emerald-300">liquidação final (-8% corretagem)</strong>{' '}
                    sobre imóveis. O ranking ordena pelo maior patrimônio final.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" /> Desafio Diário
                  </p>
                  <p className="text-xs text-slate-300">
                    Mesmas regras do Padrão (40T), mas todos os jogadores enfrentam{' '}
                    <strong className="text-white">exatamente a mesma seed</strong> do dia UTC:
                    mesmas ofertas iniciais, mesmas previsões e mesmos eventos.
                  </p>
                </div>

                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                    <Flame className="h-3.5 w-3.5" /> Corrida 5M (Endless)
                  </p>
                  <p className="text-xs text-slate-300">
                    Sem limite de tempo: vence assim que o patrimônio líquido bater{' '}
                    <strong className="text-white">R$ 5.000.000</strong> (sem liquidação final).
                    O ranking premia quem chega lá no{' '}
                    <strong className="text-rose-300">menor nº de trimestres</strong>.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <strong className="text-rose-200">Regra de Falência (todos os modos):</strong> se
                  em qualquer virada de trimestre seu patrimônio líquido cair abaixo de{' '}
                  <strong className="text-white">R$ 300.000</strong>, a partida termina
                  imediatamente em falência.
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  O que acontece na ordem exata ao clicar em &ldquo;Avançar Trimestre&rdquo;:
                </p>
                <ol className="grid gap-2 sm:grid-cols-2 text-xs text-slate-300 list-decimal list-inside">
                  <li>
                    <strong className="text-white">Receitas &amp; Custos:</strong> entram aluguéis
                    dos imóveis ocupados e saem IPTU + juros da dívida.
                  </li>
                  <li>
                    <strong className="text-white">Inflação (1%):</strong> incide apenas sobre o
                    caixa positivo parado.
                  </li>
                  <li>
                    <strong className="text-white">Desgaste &amp; Processos:</strong> imóveis perdem
                    condição (-2 ou -3 no Litoral); alugados com ≤ 60% correm risco de processo.
                  </li>
                  <li>
                    <strong className="text-white">Vacância &amp; Propostas:</strong> inquilinos
                    podem sair/entrar e chegam ofertas espontâneas de compra.
                  </li>
                  <li>
                    <strong className="text-white">Previsões &amp; Surpresas:</strong> manchetes que
                    vencem confirmam ou viram Falso Alarme; pode rolar um Cisne Negro.
                  </li>
                  <li>
                    <strong className="text-white">Reversão à Média:</strong> preços e aluguéis das
                    cidades tendem gradualmente de volta a 1,00×.
                  </li>
                  <li>
                    <strong className="text-white">Caixa Negativo:</strong> se o caixa ficar abaixo
                    de zero, o banco cobra ou dispara Leilão Forçado.
                  </li>
                  <li>
                    <strong className="text-white">Novo Mercado:</strong> novas ofertas são geradas
                    e o patrimônio líquido é recalculado.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* 2. CAIXA, INFLAÇÃO & TAXAS */}
          {step.id === 'inflation' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Dinheiro Parado Derrete: Inflação, Corretagem e Valor de Mercado
                </h3>
                <p className="mt-1 text-slate-400">
                  Manter todo o capital no banco garante derrota: a inflação corrói{' '}
                  <strong className="text-rose-300">1,00% por trimestre</strong> de todo saldo
                  positivo em caixa.
                </p>
              </div>

              {/* Simulador de inflação */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Simulador — R$ 500.000 parados em caixa
                  </span>
                  <span className="text-xs font-semibold text-white">
                    {simCashCycles} {simCashCycles === 1 ? 'trimestre' : 'trimestres'}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={40}
                  value={simCashCycles}
                  onChange={(e) => setSimCashCycles(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-slate-400">Saldo restante</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      {formatBRL(cashAfterInflation * 100)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
                    <p className="text-rose-300">Perda pela inflação</p>
                    <p className="text-base font-bold text-rose-200 mt-0.5">
                      -{formatBRL(inflationLost * 100)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-slate-400">Status</p>
                    <p
                      className={`text-base font-bold mt-0.5 ${
                        cashAfterInflation < 300_000 ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      {cashAfterInflation < 300_000 ? 'Falência!' : 'Abaixo da meta'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Taxas e custos de transação */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-1">
                  <p className="text-xs font-bold text-emerald-400">Venda com Proposta</p>
                  <p className="text-xs text-slate-300">
                    Compradores espontâneos oferecem{' '}
                    <strong className="text-white">prêmio acima do mercado</strong> e ajudam você a
                    girar imóveis valorizados pagando menos atrito.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-1">
                  <p className="text-xs font-bold text-amber-400">Venda Rápida (-8%)</p>
                  <p className="text-xs text-slate-300">
                    Você pode liquidar qualquer imóvel na hora, mas paga{' '}
                    <strong className="text-white">8% de corretagem/deságio</strong> sobre o valor
                    de mercado. No T40 (Padrão/Diário), a carteira é avaliada já com esses -8%.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-1">
                  <p className="text-xs font-bold text-rose-400">Leilão Forçado (-25%)</p>
                  <p className="text-xs text-slate-300">
                    Se o caixa fechar negativo e o limite bancário estourar, o sistema leiloa
                    imóveis a <strong className="text-white">75% do valor de mercado</strong> até
                    cobrir o rombo.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 3. PORTES & GIRO */}
          {step.id === 'scales' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Escala de Portes (1×, 3×, 8×) e Giro de Ativos Pequenos
                </h3>
                <p className="mt-1 text-slate-400">
                  Conforme seu patrimônio cresce, o mercado libera empreendimentos maiores para você
                  escalar sem precisar administrar dezenas de imóveis pequenos.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2.5">Porte</th>
                      <th className="px-3 py-2.5">Desbloqueio</th>
                      <th className="px-3 py-2.5">Preço &amp; IPTU</th>
                      <th className="px-3 py-2.5">Bônus Aluguel</th>
                      <th className="px-3 py-2.5">Desconto Reforma</th>
                      <th className="px-3 py-2.5">Saída Inquilino</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                    {SCALES_TABLE.map((row) => (
                      <tr key={row.scale}>
                        <td className="px-3 py-2.5 font-bold text-white whitespace-nowrap">
                          {row.scale}
                        </td>
                        <td className="px-3 py-2.5 text-sky-300 whitespace-nowrap">{row.unlock}</td>
                        <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">{row.price}</td>
                        <td className="px-3 py-2.5 font-semibold text-emerald-400 whitespace-nowrap">
                          {row.rentBonus}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-emerald-300 whitespace-nowrap">
                          {row.renoDiscount}
                        </td>
                        <td className="px-3 py-2.5 text-amber-300 whitespace-nowrap">
                          {row.leaveChance}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-1.5">
                  <p className="text-xs font-bold text-sky-300">Por que subir de porte vale a pena?</p>
                  <p className="text-xs text-slate-300">
                    Um <strong className="text-white">Grande Porte (8×)</strong> custa o mesmo que 8
                    imóveis padrão, mas rende <strong className="text-emerald-300">+12% mais aluguel</strong>,
                    reforma <strong className="text-emerald-300">20% mais barato</strong> e sofre
                    menos vacância (6% contra 10%). Atenção: um incêndio ou processo nele também
                    custa 8× mais!
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-1.5">
                  <p className="text-xs font-bold text-emerald-300">
                    Giro de Ativos Pequenos (&lt; 5% do patrimônio)
                  </p>
                  <p className="text-xs text-slate-300">
                    Quando um imóvel antigo passa a representar{' '}
                    <strong className="text-white">menos de 5% do seu patrimônio líquido</strong>,
                    ele recebe um grande bônus de liquidez para propostas espontâneas (até{' '}
                    <strong className="text-emerald-300">80% de chance/trim</strong>), facilitando
                    vender os pequenos do começo para concentrar em portes 3× e 8×.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 4. CIDADES, FIT & SAZONALIDADE */}
          {step.id === 'cities' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  As 5 Cidades, Matriz de Fit Demográfico e Sazonalidade
                </h3>
                <p className="mt-1 text-slate-400">
                  Cada cidade possui exatamente{' '}
                  <strong className="text-emerald-300">1 tipo Ideal (1,30×–1,35×)</strong>,{' '}
                  <strong className="text-amber-300">2 Médios (0,90×–1,05×)</strong> e{' '}
                  <strong className="text-rose-300">2 Ruins (0,60×–0,75×)</strong>. O Fit não muda
                  só o aluguel: também define a chance de reocupação (
                  <strong className="text-white">85% / 60% / 35%</strong>) e a chance base de
                  receber propostas espontâneas (
                  <strong className="text-white">25% / 15% / 8%</strong>).
                </p>
              </div>

              <div className="space-y-2.5">
                {CITY_GUIDE.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white text-sm">{c.name}</span>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-slate-200">
                          Base 1×: <strong>{formatBRL(c.basePrice * 100)}</strong>
                        </span>
                        <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-emerald-300">
                          Aluguel: <strong>{formatBRL(c.baseRent * 100)}</strong>
                        </span>
                        <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-amber-300">
                          IPTU: <strong>{c.iptu}</strong>
                        </span>
                        <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-slate-300">
                          Desgaste: <strong>-{c.wear}/trim</strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-1.5 sm:grid-cols-3 text-[11px]">
                      <div className="text-emerald-300">
                        <strong className="text-emerald-400">Ideal:</strong> {c.ideal}
                      </div>
                      <div className="text-slate-300">
                        <strong className="text-amber-300">Médio:</strong> {c.medium.join(' • ')}
                      </div>
                      <div className="text-slate-400">
                        <strong className="text-rose-400">Ruim:</strong> {c.bad.join(' • ')}
                      </div>
                    </div>

                    <p className="text-[11px] text-sky-300/90">
                      <strong>Clima / Sazonal:</strong> {c.season}
                    </p>
                    <p className="text-xs text-slate-400">{c.tip}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. CONDIÇÃO & PROCESSOS */}
          {step.id === 'condition' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Condição Física, Reformas e Risco Jurídico Quadrático
                </h3>
                <p className="mt-1 text-slate-400">
                  Todo imóvel perde <strong className="text-white">-2 pts/trim</strong> (ou{' '}
                  <strong className="text-amber-300">-3 pts/trim no Litoral</strong> por maresia),
                  além de choques como Enchentes (-25% / -30%) e Incêndios (-45%). Imóvel alugado
                  com condição <strong className="text-rose-300">≤ 60%</strong> passa a correr risco
                  crescente de ação judicial do inquilino.
                </p>
              </div>

              {/* Simulador de Condição */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Simulador — Condição de um Imóvel 1× de R$ 100k
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      simCond <= 40
                        ? 'text-rose-400'
                        : simCond <= 60
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {simCond}% de conservação
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={simCond}
                  onChange={(e) => setSimCond(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-slate-400">Valor de mercado (fator físico)</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      {Math.round(condPriceMult * 100)}% do preço cheio
                    </p>
                  </div>
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
                    <p className="text-rose-300">Chance de Processo / trim</p>
                    <p className="text-base font-bold text-rose-200 mt-0.5">
                      {condLawsuitPct.toFixed(1).replace('.', ',')}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-slate-400">Reforma até 100% (1×)</p>
                    <p className="text-base font-bold text-emerald-300 mt-0.5">
                      {formatBRL(simRenoCost * 100)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                  <p className="font-bold text-emerald-400">85% – 100% (Excelente)</p>
                  <p className="text-slate-300 mt-1">
                    Zero risco de processo, valor máximo de revenda e{' '}
                    <strong className="text-white">+5% de chance extra</strong> de receber proposta
                    espontânea.
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                  <p className="font-bold text-amber-300">41% – 60% (Zona de Alerta)</p>
                  <p className="text-slate-300 mt-1">
                    Risco de ação judicial começa a subir (até ~9,4% aos 40%) e propostas
                    espontâneas ficam menos frequentes (-5%).
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5">
                  <p className="font-bold text-rose-400">≤ 40% (Crítico)</p>
                  <p className="text-slate-300 mt-1">
                    Probabilidade de processo dispara (curva quadrática até 85%), alvo de{' '}
                    <strong className="text-white">Multa Fiscal</strong> e forte queda nas propostas
                    (-10%).
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 6. JORNAL, PREVISÕES & SURPRESAS */}
          {step.id === 'forecasts' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Jornal Diário: Confiabilidade, Precificação e Catálogo de Eventos
                </h3>
                <p className="mt-1 text-slate-400">
                  O Jornal avisa eventos com 1 a 3 trimestres de antecedência. Quando a notícia sai,
                  o mercado já <strong className="text-white">antecipa parte do preço</strong>; se
                  confirmar, aplica o resto — se virar{' '}
                  <strong className="text-slate-200">Falso Alarme</strong>, o mercado devolve a
                  precificação antecipada.
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3">
                  <p className="font-bold text-slate-200">Boato — 40%</p>
                  <p className="text-slate-400 mt-0.5">
                    Especulativo: mais chance de falhar do que confirmar, ótimo para apostar barato.
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
                  <p className="font-bold text-amber-300">Tendência — 65%</p>
                  <p className="text-amber-100/80 mt-0.5">
                    Mais provável confirmar do que falhar. Já justifica ajustar caixa ou posição.
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3">
                  <p className="font-bold text-rose-300">Alerta — 85%</p>
                  <p className="text-rose-100/80 mt-0.5">
                    Quase certo. Aja antes da virada (especialmente em Enchentes e Secas).
                  </p>
                </div>
              </div>

              {/* Tabela das 10 Previsões */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Todas as 10 Previsões Anunciadas (45% Positivas / 55% Negativas)
                </p>
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                      <tr>
                        <th className="px-3 py-2">Manchete</th>
                        <th className="px-3 py-2">Alvo</th>
                        <th className="px-3 py-2">Confiab.</th>
                        <th className="px-3 py-2">Efeito se Confirmar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                      {FORECAST_CATALOG.map((f) => (
                        <tr key={f.name}>
                          <td
                            className={`px-3 py-2 font-semibold whitespace-nowrap ${
                              f.positive ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {f.name}
                          </td>
                          <td className="px-3 py-2 text-slate-300 whitespace-nowrap">{f.target}</td>
                          <td className="px-3 py-2 text-slate-400 whitespace-nowrap">{f.rel}</td>
                          <td className="px-3 py-2 text-slate-200">{f.effect}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tabela das 8 Surpresas */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Eventos Surpresa (Cisnes Negros — sem aviso prévio)
                </p>
                <div className="grid gap-2 sm:grid-cols-2 text-xs">
                  {SURPRISE_CATALOG.map((ev) => (
                    <div
                      key={ev.name}
                      className={`rounded-xl border p-3 ${
                        ev.positive
                          ? 'border-emerald-500/25 bg-emerald-500/5'
                          : 'border-purple-500/25 bg-purple-500/5'
                      }`}
                    >
                      <p
                        className={`font-bold ${
                          ev.positive ? 'text-emerald-300' : 'text-purple-200'
                        }`}
                      >
                        {ev.name}
                      </p>
                      <p className="text-slate-300 mt-0.5">{ev.effect}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. CRÉDITO & FALÊNCIA */}
          {step.id === 'credit' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Alavancagem Bancária, Aperto Monetário (4,5%) e Leilão Forçado
                </h3>
                <p className="mt-1 text-slate-400">
                  Você pode financiar até <strong className="text-white">60% do seu patrimônio líquido</strong>{' '}
                  — seja pegando empréstimo no painel de Banco ou usando o botão{' '}
                  <strong className="text-emerald-300">&ldquo;Financiar em 1 clique&rdquo;</strong>{' '}
                  direto na oferta do mercado.
                </p>
              </div>

              {/* Simulador de Crédito */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                    Simulador de Juros — Dívida de {formatBRL(simDebtK * 100_000)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSimTightCredit((v) => !v)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold border transition cursor-pointer ${
                      simTightCredit
                        ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    }`}
                  >
                    {simTightCredit ? 'Aperto Monetário (4,5%/trim)' : 'Juros Normais (1,4%/trim)'}
                  </button>
                </div>

                <input
                  type="range"
                  min={50}
                  max={2_000}
                  step={50}
                  value={simDebtK}
                  onChange={(e) => setSimDebtK(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />

                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-slate-400">Juros por trimestre</p>
                    <p
                      className={`text-base font-bold mt-0.5 ${
                        simTightCredit ? 'text-rose-300' : 'text-white'
                      }`}
                    >
                      -{formatBRL(quarterlyInterest * 100)} / trim
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                    <p className="text-slate-400">Custo acumulado em 5 trimestres</p>
                    <p
                      className={`text-base font-bold mt-0.5 ${
                        simTightCredit ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    >
                      -{formatBRL(fiveCyclesInterest * 100)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-1.5">
                  <p className="font-bold text-amber-300">Por que o Aperto Monetário é perigoso?</p>
                  <p className="text-slate-300">
                    Em juros normais (<strong className="text-white">1,4%/trim</strong>), imóveis
                    com Fit Ideal rendem mais do que o banco cobra. Mas durante um{' '}
                    <strong className="text-rose-300">Aperto Monetário (4,5%/trim por 5t)</strong>,
                    os juros superam o aluguel líquido e os preços caem -18% — reduzindo seu limite
                    de crédito bem na hora que o caixa aperta.
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-1.5">
                  <p className="font-bold text-rose-300">Como evitar Leilão Forçado</p>
                  <p className="text-slate-300">
                    Mantenha folga entre sua dívida e o teto de 60%. Quando aparecer{' '}
                    <strong className="text-white">Aperto Monetário</strong> no Jornal, pause novas
                    compras alavancadas, aceite boas propostas espontâneas e amortize a dívida antes
                    da taxa saltar para 4,5%.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 8. ESTRATÉGIA */}
          {step.id === 'playbook' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Playbook Estratégico: Como Dominar o Ranking
                </h3>
                <p className="mt-1 text-slate-400">
                  Resumo prático das decisões que mais separam partidas medianas dos recordes no
                  ranking.
                </p>
              </div>

              <div className="grid gap-3 md:grid-cols-2 text-xs">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
                  <p className="font-bold text-emerald-300 text-sm">
                    Regras de Ouro (Qualquer Modo)
                  </p>
                  <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                    <li>
                      <strong className="text-white">Priorize Fit Ideal:</strong> 1,30×–1,35× de
                      aluguel + 85% de reocupação + 25% de propostas espontâneas batem quase
                      qualquer desconto em Fit Ruim.
                    </li>
                    <li>
                      <strong className="text-white">Diversifique cidades:</strong> colocar tudo em
                      Metrópole ou Litoral te expõe a Enchentes; Rural/Agro + Universitária +
                      Subúrbio equilibram o risco.
                    </li>
                    <li>
                      <strong className="text-white">Reforme antes dos 60%:</strong> uma reforma
                      preventiva custa muito menos do que um processo judicial + desvalorização.
                    </li>
                    <li>
                      <strong className="text-white">Compre na baixa, gire na alta:</strong> cidades
                      em 0,75×–0,90× de preço são pechinchas; se uma proposta espontânea vier com
                      a cidade em 1,25×+, realize o lucro!
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
                  <p className="font-bold text-rose-300 text-sm">
                    Dicas Específicas por Modo
                  </p>
                  <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                    <li>
                      <strong className="text-white">Padrão / Diário (T35–T40):</strong> lembre-se
                      da liquidação final (-8% nos imóveis). Nos últimos 4 trimestres, aceite boas
                      propostas espontâneas e evite comprar imóveis caros demais que não se pagam a
                      tempo.
                    </li>
                    <li>
                      <strong className="text-white">Corrida 5M:</strong> use alavancagem saudável
                      em juros normais (1,4%), migre para portes <strong className="text-sky-300">3×</strong>{' '}
                      (em R$ 800k) e <strong className="text-sky-300">8×</strong> (em R$ 2,2M) e
                      aproveite o bônus de saída para vender os imóveis 1× antigos.
                    </li>
                    <li>
                      <strong className="text-white">Defesa contra 4,5%:</strong> se surgir Aperto
                      Monetário no Jornal com dívida alta, amortize antes da confirmação para não
                      sangrar o fluxo de caixa por 5 trimestres.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé com navegação Anterior / Próximo */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/90 px-5 py-3.5">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>

          <span className="text-xs text-slate-400">
            Capítulo <strong className="text-white">{stepIdx + 1}</strong> de {STEPS.length}
          </span>

          {stepIdx < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              Próximo
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              Entendi, vamos jogar!
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
