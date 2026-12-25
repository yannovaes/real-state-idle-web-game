import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Hammer,
  Landmark,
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
    baseRent: 1_850,
    iptu: '0,70%',
    wear: 2,
    ideal: 'República / Studio (1,30×)',
    medium: ['Apto / Sala (1,00×)', 'Flat / Veraneio (0,90×)'],
    bad: ['Casa / Sobrado (0,65×)', 'Chácara / Galpão (0,35×)'],
    tip: 'Ticket acessível (R$ 80k) com ótimo yield em Repúblicas. Ideal para começar cedo sem travar o caixa.',
  },
  {
    id: 'metropole',
    name: 'Metrópole',
    basePrice: 110_000,
    baseRent: 2_650,
    iptu: '1,10%',
    wear: 2,
    ideal: 'Apto / Sala (1,30×)',
    medium: ['República / Studio (1,05×)', 'Flat / Veraneio (0,95×)'],
    bad: ['Casa / Sobrado (0,70×)', 'Chácara / Galpão (0,35×)'],
    tip: 'Maior aluguel base (R$ 2.650), mas também o maior IPTU (1,10%). Forte alavancagem em ciclos de alta.',
  },
  {
    id: 'suburbio',
    name: 'Subúrbio',
    basePrice: 90_000,
    baseRent: 2_050,
    iptu: '0,65%',
    wear: 2,
    ideal: 'Casa / Sobrado (1,30×)',
    medium: ['Apto / Sala (0,95×)', 'Chácara / Galpão (0,85×)'],
    bad: ['República / Studio (0,60×)', 'Flat / Veraneio (0,55×)'],
    tip: 'Equilíbrio sólido entre preço, IPTU moderado (0,65%) e boa liquidez para Casas e Sobrados.',
  },
  {
    id: 'rural_agro',
    name: 'Rural / Agro',
    basePrice: 70_000,
    baseRent: 1_550,
    iptu: '0,30%',
    wear: 2,
    ideal: 'Chácara / Galpão (1,30×)',
    medium: ['Casa / Sobrado (0,90×)', 'Flat / Veraneio (0,85×)'],
    bad: ['Apto / Sala (0,45×)', 'República / Studio (0,30×)'],
    tip: 'Menor preço base (R$ 70k) e menor IPTU do jogo (0,30%). Ótimo porto seguro para diversificação.',
  },
  {
    id: 'litoral',
    name: 'Litoral',
    basePrice: 100_000,
    baseRent: 2_350,
    iptu: '0,95%',
    wear: 3,
    ideal: 'Flat / Veraneio (1,30×)',
    medium: ['Casa / Sobrado (1,05×)', 'Apto / Sala (0,95×)'],
    bad: ['República / Studio (0,70×)', 'Chácara / Galpão (0,40×)'],
    tip: 'Sazonalidade forte (alta no Verão, baixa no Inverno) e desgaste mais rápido pela maresia (-3 pts/trim).',
  },
] as const;

const STEPS = [
  { id: 'overview', label: '1. Objetivo & Modos', icon: Trophy },
  { id: 'inflation', label: '2. Caixa vs Imóveis', icon: TrendingUp },
  { id: 'cities', label: '3. Cidades & Fit', icon: Building2 },
  { id: 'condition', label: '4. Condição & Riscos', icon: Hammer },
  { id: 'forecasts', label: '5. Boatos & Surpresas', icon: Radio },
  { id: 'credit', label: '6. Crédito & Falência', icon: Landmark },
] as const;

export function TutorialModal({ isOpen, onClose }: TutorialModalProps) {
  const [step, setStep] = useState(0);

  // Mini-simulador 2: Inflação vs Imóvel
  const [simQuarters, setSimQuarters] = useState(20);
  // Mini-simulador 3: Cidade selecionada
  const [selectedCityIdx, setSelectedCityIdx] = useState(0);
  // Mini-simulador 4: Condição do imóvel (0..100)
  const [simCondition, setSimCondition] = useState(55);
  // Mini-simulador 5: Cenário de boato
  const [rumorOutcome, setRumorOutcome] = useState<'announced' | 'confirmed' | 'false'>('announced');
  // Mini-simulador 6: Alavancagem
  const [simDebtPct, setSimDebtPct] = useState(30);
  const [simTightCredit, setSimTightCredit] = useState(false);

  if (!isOpen) return null;

  // Cálculos do Simulador 2 (Inflação 1%/trim sobre R$ 500k parados)
  const idleCashAfter = Math.round(500_000 * Math.pow(0.99, simQuarters));
  const inflationLost = 500_000 - idleCashAfter;
  const investedRentEst = Math.round(500_000 * 0.032 * simQuarters);

  // Cálculos do Simulador 4 (mesma fórmula exata da engine Rust)
  const lawsuitProbPct =
    simCondition > 40
      ? 0
      : Number((5 + 70 * Math.pow((40 - simCondition) / 40, 2)).toFixed(2));
  const lawsuitPenalty =
    simCondition > 40
      ? 0
      : Math.round(100_000 * (0.2 + 0.3 * ((40 - simCondition) / 40)));
  const fineRisk = simCondition <= 60;
  const exemplaryZone = simCondition >= 85;
  const renoTo65Cost = simCondition < 65 ? (65 - simCondition) * 350 : 0;
  const renoTo100Cost = simCondition < 100 ? (100 - simCondition) * 350 : 0;

  // Cálculos do Simulador 6 (Crédito)
  const sampleNetWorth = 600_000;
  const maxLoan = sampleNetWorth * 0.6;
  const loanAmount = Math.round((sampleNetWorth * simDebtPct) / 100);
  const interestRate = simTightCredit ? 0.028 : 0.014;
  const quarterlyInterest = Math.round(loanAmount * interestRate);

  const city = CITY_GUIDE[selectedCityIdx];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial interativo do Imobiliário Idle"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-5"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 p-1.5 text-emerald-400">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Guia Interativo — Imobiliário Idle
              </h2>
              <p className="text-[11px] text-slate-400">
                Teste as fórmulas reais do motor antes de arriscar seu patrimônio
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar tutorial"
            className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 p-1.5 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Barra de etapas */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 bg-slate-950/40 px-4 py-2">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            const active = idx === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(idx)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.label}
              </button>
            );
          })}
        </div>

        {/* Conteúdo rolável */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm text-slate-200">
          {step === 0 && (
            <div className="space-y-4">
              <p className="text-slate-300 leading-relaxed">
                Você começa com <strong className="text-emerald-300">R$ 500.000 em caixa</strong> e
                toma decisões a cada <strong>trimestre</strong> (compra, reforma sob medida, venda
                e crédito). O objetivo é multiplicar seu <strong>Patrimônio Líquido</strong> (Caixa
                + Imóveis − Dívida) sem nunca quebrar abaixo de{' '}
                <strong className="text-rose-300">R$ 300.000</strong>.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-xs uppercase">
                    <Trophy className="h-4 w-4" /> Clássico (40 Trim.)
                  </div>
                  <p className="text-xs text-slate-300">
                    10 anos completos. Ao fim do T40, imóveis são avaliados a 95% (deságio de
                    liquidação). Termine com <strong>≥ R$ 500k</strong> para vencer e dispute o
                    maior patrimônio.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-amber-300 font-bold text-xs uppercase">
                    <Sparkles className="h-4 w-4" /> Desafio Diário
                  </div>
                  <p className="text-xs text-slate-300">
                    Mesmas regras dos 40 trimestres, mas <strong>todos os jogadores recebem a
                    exata mesma seed</strong> (ofertas, boatos e surpresas) durante o dia UTC.
                  </p>
                </div>

                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-rose-300 font-bold text-xs uppercase">
                    <Flame className="h-4 w-4" /> Corrida 5M (Endless)
                  </div>
                  <p className="text-xs text-slate-300">
                    Sem limite de tempo: atinja <strong>R$ 5.000.000 (10×)</strong> no{' '}
                    <strong>menor número de trimestres</strong>! Cair abaixo de R$ 300k líquidos
                    encerra na hora.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-300 space-y-1">
                <p className="font-bold text-white">Ordem de execução quando você avança um trimestre:</p>
                <p>
                  1. Previsões vencidas resolvem → 2. Pode ocorrer evento surpresa → 3. Inquilinos
                  pagam aluguel, desgastam o imóvel, saem ou processam (se ≤ 40%) → 4. Cobra IPTU,
                  juros da dívida e inflação de 1% sobre caixa parado → 5. Se caixa ficar negativo,
                  ocorre leilão forçado → 6. Checa falência (&lt; R$ 300k) e condição de vitória.
                </p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-slate-300 leading-relaxed">
                <strong>Dinheiro parado derrete:</strong> todo trimestre,{' '}
                <strong className="text-amber-300">1,0% do seu caixa positivo</strong> é corroído
                pela inflação. Por isso, deixar os R$ 500k parados garante derrota. Imóveis geram
                aluguel trimestral e protegem o capital, mas exigem <strong>IPTU</strong> e{' '}
                <strong>reformas</strong> periódicas.
              </p>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    Simulador: deixar R$ 500k parados por <strong className="text-amber-300">{simQuarters} trimestres</strong>
                  </span>
                  <span className="text-slate-400">({(simQuarters / 4).toFixed(1)} anos)</span>
                </div>

                <input
                  type="range"
                  min={1}
                  max={40}
                  value={simQuarters}
                  onChange={(e) => setSimQuarters(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5">
                    <p className="text-slate-400">Caixa restante (parado)</p>
                    <p className="text-base font-bold text-rose-300">
                      {formatBRL(idleCashAfter * 100)}
                    </p>
                    <p className="text-[11px] text-rose-200/80">
                      Perda por inflação: -{formatBRL(inflationLost * 100)}
                    </p>
                  </div>

                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                    <p className="text-slate-400">Aluguel bruto estimado*</p>
                    <p className="text-base font-bold text-emerald-300">
                      +{formatBRL(investedRentEst * 100)}
                    </p>
                    <p className="text-[11px] text-emerald-200/80">
                      *Carteira alocada (~3,2%/trim)
                    </p>
                  </div>

                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5">
                    <p className="text-slate-400">Reserva recomendada</p>
                    <p className="text-base font-bold text-sky-300">R$ 30k – R$ 60k</p>
                    <p className="text-[11px] text-sky-200/80">
                      Evita leilão forçado em surpresas sem sangrar inflação
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-slate-300 leading-relaxed">
                Cada uma das 5 cidades tem um perfil de demanda. Comprar o tipo{' '}
                <strong className="text-emerald-300">Ideal</strong> dá{' '}
                <strong>+30% de aluguel (1,30×)</strong>, <strong>85% de chance de reocupação</strong> e <strong>60% de liquidez na venda</strong> e reocupação muito mais rápida se ficar vago.
                Comprar um tipo <strong className="text-rose-300">Ruim</strong> derruba o aluguel
                para <strong>0,60×–0,75×</strong> (e 35% de reocupação), mas costuma surgir com desconto maior no mercado para especulação.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {CITY_GUIDE.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCityIdx(i)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      selectedCityIdx === i
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-white">{city.name}</h3>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">
                      Base: <strong>{formatBRL(city.basePrice * 100)}</strong>
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-emerald-300">
                      Aluguel: <strong>{formatBRL(city.baseRent * 100)}</strong>
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-sky-300">
                      IPTU: <strong>{city.iptu}</strong>
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-amber-300">
                      Desgaste: <strong>-{city.wear} pts/trim</strong>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                    <p className="text-[11px] font-bold text-emerald-300 uppercase">Ideal (85% reoc.)</p>
                    <p className="mt-1 text-white font-semibold">{city.ideal}</p>
                  </div>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                    <p className="text-[11px] font-bold text-amber-300 uppercase">Médio (60% reoc.)</p>
                    <p className="mt-1 text-slate-200">{city.medium.join(', ')}</p>
                  </div>
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5">
                    <p className="text-[11px] font-bold text-rose-300 uppercase">Ruim (35% reoc.)</p>
                    <p className="mt-1 text-slate-200">{city.bad.join(', ')}</p>
                  </div>
                </div>

                <p className="text-xs text-slate-300 border-t border-slate-800 pt-2.5">
                  <strong>Dica:</strong> {city.tip}
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-slate-300 leading-relaxed">
                Imóveis desgastam todo trimestre. Arraste o controle abaixo para ver exatamente o
                que acontece em cada faixa de condição (exemplo em um imóvel base de R$ 100k):
              </p>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    Condição simulada:{' '}
                    <strong className="text-base text-white">{simCondition}%</strong>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-bold ${
                      exemplaryZone
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : simCondition > 60
                          ? 'bg-sky-500/20 text-sky-300'
                          : simCondition > 40
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {exemplaryZone
                      ? 'Zona Exemplar (≥ 85%)'
                      : simCondition > 60
                        ? 'Zona Segura (61–84%)'
                        : simCondition > 40
                          ? 'Alerta de Multa (41–60%)'
                          : 'Risco Judicial (≤ 40%)'}
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={100}
                  value={simCondition}
                  onChange={(e) => setSimCondition(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div
                    className={`rounded-lg border p-2.5 ${
                      lawsuitProbPct > 0
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <p className="text-slate-400">Processo judicial (alugado)</p>
                    <p className="text-base font-bold text-rose-300">{lawsuitProbPct}% / trim</p>
                    <p className="text-[11px] text-slate-400">
                      Indenização: {formatBRL(lawsuitPenalty * 100)}
                    </p>
                  </div>

                  <div
                    className={`rounded-lg border p-2.5 ${
                      fineRisk
                        ? 'border-amber-500/40 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <p className="text-slate-400">Multa em vistoria fiscal</p>
                    <p className="text-base font-bold text-amber-300">
                      {fineRisk ? 'R$ 8.000 (8%)' : 'Isento'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {fineRisk ? 'Vulnerável a Multa Fiscal' : 'Acima de 60% não leva multa'}
                    </p>
                  </div>

                  <div
                    className={`rounded-lg border p-2.5 ${
                      exemplaryZone
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <p className="text-slate-400">Inquilino Exemplar</p>
                    <p className="text-base font-bold text-emerald-300">
                      {exemplaryZone ? 'Ativo (3%/trim)' : 'Inativo'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {exemplaryZone ? '+10% aluguel e +5 pts condição' : 'Exige condição ≥ 85%'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-xs text-slate-300">
                  <span>
                    Custo reforma p/ 65%: <strong>{formatBRL(renoTo65Cost * 100)}</strong> • p/
                    100%: <strong>{formatBRL(renoTo100Cost * 100)}</strong>
                  </span>
                  <span className="text-sky-300">
                    Use o botão <strong>±%</strong> na carteira para reformar exatamente até 41%,
                    61% ou 85%!
                  </span>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <p className="text-slate-300 leading-relaxed">
                Todo trimestre surge uma <strong>Previsão de Mercado</strong> com prazo de 1 a 3
                trimestres e confiabilidade (<strong>60%</strong>, <strong>75%</strong> ou{' '}
                <strong>90%</strong>). O mercado já precifica <strong>20% do impacto</strong> na
                hora do anúncio (<em>&ldquo;buy the rumor&rdquo;</em>).
              </p>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['announced', '1. No Anúncio (+20% previsto)'],
                    ['confirmed', '2. Se Confirmar'],
                    ['false', '3. Se for Falso Alarme'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRumorOutcome(key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      rumorOutcome === key
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2 text-xs">
                {rumorOutcome === 'announced' && (
                  <>
                    <p className="font-bold text-sky-300">
                      Exemplo: &ldquo;Novo Parque Tecnológico (+20% no preço, 75% de chance)&rdquo;
                    </p>
                    <p className="text-slate-300">
                      Imediatamente ao anunciar, os preços da cidade já sobem <strong>+4%</strong>{' '}
                      (20% do impacto total). Quem já tinha imóveis ali lucra na hora; quem compra
                      depois paga um pouco mais caro.
                    </p>
                  </>
                )}
                {rumorOutcome === 'confirmed' && (
                  <>
                    <p className="font-bold text-emerald-300">
                      Evento Confirmado: aplica os 80% restantes (+16% extras)!
                    </p>
                    <p className="text-slate-300">
                      Os preços completam a alta cheia de +20%. É o melhor momento para{' '}
                      <strong>colocar imóveis à venda</strong> e realizar lucro antes de o mercado
                      voltar à média (reversão gradual de 10% por trimestre).
                    </p>
                  </>
                )}
                {rumorOutcome === 'false' && (
                  <>
                    <p className="font-bold text-rose-300">
                      Falso Alarme: devolve os +4% E sofre rebote adicional de -3%!
                    </p>
                    <p className="text-slate-300">
                      Perseguir boatos de baixa confiabilidade (60%) pune quem comprou caro. Para
                      previsões negativas (ex.: Enchente), vale vender ou reformar antes do prazo!
                    </p>
                  </>
                )}
              </div>

              <p className="text-xs text-slate-400">
                Além das previsões, há <strong>Eventos Surpresa</strong> sem aviso prévio (22% por
                trimestre, subindo para 30% na reta final do Clássico): Multa Fiscal, Inadimplência
                em Massa, Onda de Turismo, Alagamento Relâmpago, entre outros.
              </p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <p className="text-slate-300 leading-relaxed">
                O <strong>Crédito Imobiliário</strong> permite alavancar até{' '}
                <strong>60% do seu patrimônio líquido</strong> para aproveitar pechinchas ou
                acelerar na <strong>Corrida 5M</strong> — mas cobra juros trimestrais e aumenta seu
                risco de caixa negativo.
              </p>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Dívida simulada (sobre R$ 600k de patrimônio):{' '}
                    <strong className="text-amber-300">
                      {simDebtPct}% ({formatBRL(loanAmount * 100)})
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSimTightCredit((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 font-semibold transition cursor-pointer ${
                      simTightCredit
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    {simTightCredit ? 'Aperto Monetário (2,8%/trim)' : 'Juros Normais (1,4%/trim)'}
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={60}
                  value={simDebtPct}
                  onChange={(e) => setSimDebtPct(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-slate-900 p-2.5">
                    <p className="text-slate-400">Limite máximo (60%)</p>
                    <p className="text-base font-bold text-white">{formatBRL(maxLoan * 100)}</p>
                  </div>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                    <p className="text-slate-400">Juros por trimestre</p>
                    <p className="text-base font-bold text-amber-300">
                      -{formatBRL(quarterlyInterest * 100)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5">
                    <p className="text-slate-400">Caixa negativo</p>
                    <p className="text-base font-bold text-rose-300">Leilão (-25%)</p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 flex items-start gap-2.5 text-xs text-rose-100">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <strong>Leilão Forçado e Falência:</strong> se o caixa fechar negativo após IPTU,
                  juros ou processo, o banco leiloa seu imóvel de menor valor com{' '}
                  <strong>25% de deságio</strong> automaticamente. Se o Patrimônio Líquido cair
                  abaixo de <strong>R$ 300.000</strong>, você vai à falência instantaneamente.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé de navegação */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/80 px-5 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-slate-200 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>

          <span className="text-xs text-slate-400">
            Passo {step + 1} de {STEPS.length}
          </span>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              Próximo
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
            >
              Entendi — Vamos Jogar!
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
