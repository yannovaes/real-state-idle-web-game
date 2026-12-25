import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Landmark,
  Layers,
  Lock,
  LogOut,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { ApiError, prewarmApi, type UserPublic } from '../lib/api';
import type { GameMode } from '../lib/engine';
import { formatErrorMessage } from '../lib/format';

interface EntryScreenProps {
  user: UserPublic | null;
  authChecking: boolean;
  wasmReady: boolean;
  engineVersion: number;
  startingMatch: boolean;
  onLogin: (identifier: string, password: string) => Promise<UserPublic>;
  onRegister: (username: string, email: string, password: string) => Promise<UserPublic>;
  onGuest: () => Promise<UserPublic>;
  onLogout: () => void;
  onStartRanked: (mode: GameMode) => Promise<void>;
  onStartDemo: () => void;
  onStartDemoRush: () => void;
  onOpenLeaderboard: () => void;
  onOpenTutorial: () => void;
}

const USERNAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,22}[a-zA-Z0-9]$/;
const EMAIL_RE = /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}$/;

function validateUsername(raw: string): string | null {
  const u = raw.trim();
  if (u.length === 0) return null;
  if (u.length < 3 || u.length > 24) return 'Use entre 3 e 24 caracteres.';
  if (u.startsWith('_') || u.startsWith('-') || u.endsWith('_') || u.endsWith('-')) {
    return 'Não comece nem termine com _ ou -.';
  }
  if (!USERNAME_RE.test(u)) return 'Use apenas letras, números, _ ou -.';
  if (!/[a-zA-Z]/.test(u)) return 'Inclua pelo menos uma letra.';
  if (u.toLowerCase().startsWith('visitante_')) return 'Prefixo "visitante_" é reservado.';
  return null;
}

function validateEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  if (e.length === 0) return null;
  if (e.length > 120 || e.includes('..') || !EMAIL_RE.test(e)) {
    return 'Informe um e-mail válido (ex.: voce@dominio.com).';
  }
  return null;
}

function passwordStrength(pwd: string): {
  score: number;
  label: string;
  barCls: string;
  textCls: string;
} {
  if (!pwd) return { score: 0, label: '', barCls: 'bg-slate-700', textCls: 'text-slate-500' };
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (pwd.length >= 12) score += 1;
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd)) score += 1;
  if (/[^a-zA-Z0-9]/.test(pwd)) score += 1;

  if (pwd.length < 8 || score <= 1) {
    return { score: 1, label: 'Fraca', barCls: 'bg-rose-500', textCls: 'text-rose-400' };
  }
  if (score <= 3) {
    return { score: 2, label: 'Média', barCls: 'bg-amber-400', textCls: 'text-amber-300' };
  }
  return { score: 3, label: 'Forte', barCls: 'bg-emerald-400', textCls: 'text-emerald-300' };
}

export function EntryScreen({
  user,
  authChecking,
  wasmReady,
  startingMatch,
  onLogin,
  onRegister,
  onGuest,
  onLogout,
  onStartRanked,
  onStartDemo,
  onStartDemoRush,
  onOpenLeaderboard,
  onOpenTutorial,
}: EntryScreenProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; email?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameError = useMemo(
    () => fieldErrors.username ?? validateUsername(username),
    [fieldErrors.username, username],
  );
  const emailError = useMemo(
    () => fieldErrors.email ?? validateEmail(email),
    [fieldErrors.email, email],
  );
  const passwordLengthOk = password.length >= 8 && password.length <= 128;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const strength = useMemo(() => passwordStrength(password), [password]);

  const canSubmitRegister =
    username.trim().length >= 3 &&
    !usernameError &&
    email.trim().length > 0 &&
    !emailError &&
    passwordLengthOk &&
    passwordsMatch;

  const handleError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.code === 'username_already_taken' || err.code === 'invalid_username') {
        setFieldErrors((prev) => ({ ...prev, username: formatErrorMessage(err.code) }));
      } else if (err.code === 'email_already_taken' || err.code === 'invalid_email') {
        setFieldErrors((prev) => ({ ...prev, email: formatErrorMessage(err.code) }));
      }
      setError(formatErrorMessage(err.code));
    } else {
      setError(
        'Não foi possível conectar ao servidor. Tente novamente ou use o Modo Demo Offline.',
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (tab === 'register') {
      setTouched({ username: true, email: true, password: true, confirmPassword: true });
      const uErr = validateUsername(username);
      const eErr = validateEmail(email);
      if (uErr || !username.trim()) {
        setError(uErr ?? 'Informe um nome de usuário válido.');
        return;
      }
      if (eErr || !email.trim()) {
        setError(eErr ?? 'Informe um e-mail válido.');
        return;
      }
      if (!passwordLengthOk) {
        setError('A senha precisa ter entre 8 e 128 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('A confirmação de senha não confere.');
        return;
      }
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        await onLogin(identifier.trim(), password);
      } else {
        await onRegister(username.trim(), email.trim().toLowerCase(), password);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setBusy(true);
    try {
      await onGuest();
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleStartRanked = async (mode: GameMode) => {
    setError(null);
    try {
      await onStartRanked(mode);
    } catch (err) {
      handleError(err);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col relative overflow-x-clip">
      {/* Glow decorativo sutil no topo */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-105 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_62%)]"
      />

      <header className="relative z-10 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-emerald-500/25 to-emerald-600/10 border border-emerald-500/35 text-emerald-400 shadow-sm shadow-emerald-500/10">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight leading-none text-white">
                Imobiliário Idle
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Simulador Econômico • Estratégia &amp; Mercado Imobiliário
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Ranking
            </button>
            <button
              type="button"
              onClick={onOpenTutorial}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
              Guia Completo
            </button>
            {user && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 lg:py-12 grid gap-8 lg:grid-cols-12 items-start">
        {/* Coluna Esquerda: Proposta, Modos & Demo Offline */}
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              5 Cidades • Portes 1× / 3× / 8× • Motor Determinístico Anti-Cheat
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-white leading-[1.12]">
              Transforme{' '}
              <span className="bg-linear-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
                R$ 500 mil
              </span>{' '}
              em um império imobiliário.
            </h2>

            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl">
              Leia as manchetes do Jornal Diário, combine o perfil demográfico ideal em 5 cidades,
              escale de estúdios a grandes empreendimentos e sobreviva à inflação trimestral,
              enchentes, processos judiciais e apertos monetários de 4,5%/trim.
            </p>
          </div>

          {/* 2 Cards pareados de Modos */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/75 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                  <Trophy className="h-3.5 w-3.5" />
                  Padrão &amp; Diário (40T)
                </span>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  10 Anos
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Feche o Trimestre 40 acima de <strong className="text-white">R$ 500.000</strong>{' '}
                (com liquidação final). No <strong className="text-amber-300">Diário</strong>,
                todos jogam exatamente a mesma seed do dia.
              </p>
            </div>

            <div className="rounded-2xl border border-rose-500/25 bg-slate-900/75 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-400">
                  <Flame className="h-3.5 w-3.5" />
                  Corrida 5M (Endless)
                </span>
                <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                  Menor Tempo
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Sem limite de trimestres: atinja{' '}
                <strong className="text-white">R$ 5.000.000</strong> no menor número de turnos.
                Abaixo de <strong className="text-rose-400">R$ 300k</strong> é falência na hora.
              </p>
            </div>
          </div>

          {/* 3 Pilares rápidos */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-3.5">
              <TrendingUp className="h-4 w-4 text-emerald-400 mb-1.5" />
              <p className="text-xs font-bold text-white">Inflação 1%/trim</p>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Dinheiro parado derrete. Imóveis preservam valor e geram renda.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-3.5">
              <Layers className="h-4 w-4 text-sky-400 mb-1.5" />
              <p className="text-xs font-bold text-white">Portes 1×, 3× e 8×</p>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Empreendimentos maiores rendem mais, reformam barato e têm menos vacância.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-3.5">
              <Landmark className="h-4 w-4 text-amber-400 mb-1.5" />
              <p className="text-xs font-bold text-white">Crédito 1,4% / 4,5%</p>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                Alavanque até 60% do patrimônio, mas cuidado com o Aperto Monetário.
              </p>
            </div>
          </div>

          {/* Bloco Demo Offline alinhado */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 border border-slate-700/70 text-slate-300">
                <WifiOff className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-white">Quer testar agora sem criar conta?</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  O Modo Demo roda 100% offline no seu navegador (não envia pontuação para o
                  ranking global).
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={!wasmReady}
                onClick={onStartDemo}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/90 hover:bg-slate-700 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-100 transition cursor-pointer"
              >
                <Play className="h-4 w-4 text-emerald-400 shrink-0" />
                Demo Padrão (40 Trim.)
              </button>
              <button
                type="button"
                disabled={!wasmReady}
                onClick={onStartDemoRush}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-rose-200 transition cursor-pointer"
              >
                <Flame className="h-4 w-4 text-rose-400 shrink-0" />
                Demo Corrida 5M
              </button>
            </div>
          </div>
        </section>

        {/* Coluna Direita: Autenticação / Seleção de Partida Ranqueada */}
        <section className="lg:col-span-5">
          <div
            className="rounded-2xl border border-slate-800 bg-slate-900/95 p-6 shadow-2xl shadow-black/40"
            onMouseEnter={prewarmApi}
            onFocus={prewarmApi}
          >
            {!wasmReady && (
              <div className="mb-4 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                Carregando motor de simulação...
              </div>
            )}

            {authChecking ? (
              <div className="py-14 text-center text-sm text-slate-400">
                Verificando sessão...
              </div>
            ) : user ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-400">Conectado como</p>
                    <p className="text-lg font-bold text-white flex items-center gap-2 truncate">
                      <span className="truncate">{user.username}</span>
                      {user.is_guest && (
                        <span className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-300 shrink-0">
                          Visitante
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
                    <Trophy className="h-5 w-5" />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
                  >
                    <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={!wasmReady || startingMatch}
                    onClick={() => handleStartRanked('standard')}
                    className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-3.5 text-left text-slate-950 transition cursor-pointer shadow-lg shadow-emerald-500/15"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm flex items-center gap-2">
                        <Play className="h-4 w-4 fill-current" />
                        {startingMatch ? 'Iniciando partida...' : 'Nova Partida Ranqueada'}
                      </span>
                      <span className="rounded bg-slate-950/15 px-2 py-0.5 text-[11px] font-bold">
                        40 Trim.
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-900/80">
                      Seed exclusiva assinada pelo servidor • Vale para o Ranking Global.
                    </p>
                  </button>

                  {user.is_guest ? (
                    <div className="w-full rounded-xl border border-slate-800 bg-slate-950/75 px-4 py-3.5 text-left space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm flex items-center gap-2 text-slate-400">
                          <Lock className="h-4 w-4 text-amber-400/80" />
                          Desafio Diário
                        </span>
                        <span className="rounded bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          Exige Conta
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Contas <strong className="text-slate-200">Visitante</strong> não podem
                        participar do Desafio Diário para preservar a justiça da seed única do dia.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('register');
                          setError(null);
                          onLogout();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Criar conta gratuita para liberar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!wasmReady || startingMatch}
                      onClick={() => handleStartRanked('daily')}
                      className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 px-4 py-3.5 text-left text-amber-100 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm flex items-center gap-2 text-amber-300">
                          <Calendar className="h-4 w-4" />
                          Desafio Diário
                        </span>
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                          Seed do Dia
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-amber-100/75">
                        Todos os jogadores enfrentam o mesmo mercado e os mesmos eventos hoje.
                      </p>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!wasmReady || startingMatch}
                    onClick={() => handleStartRanked('rush_5m')}
                    className="w-full rounded-xl border border-rose-500/45 bg-rose-500/12 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-3.5 text-left text-rose-100 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm flex items-center gap-2 text-rose-300">
                        <Flame className="h-4 w-4" />
                        Corrida 5M (Endless)
                      </span>
                      <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                        10× • Menor Trim.
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-rose-100/75">
                      Atinja R$ 5.000.000 no menor nº de trimestres • Abaixo de R$ 300k quebra na
                      hora.
                    </p>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg font-bold text-white">Entrar para o Ranking</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Jogue imediatamente como visitante ou crie sua conta definitiva com usuário
                    exclusivo.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGuest}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-3 text-sm font-bold text-slate-950 transition cursor-pointer shadow-lg shadow-emerald-500/15"
                >
                  <Sparkles className="h-4 w-4" />
                  {busy ? 'Conectando...' : 'Entrar como Visitante (1 clique)'}
                </button>
                <p className="-mt-2 text-center text-[11px] text-slate-400">
                  Visitantes jogam Padrão e Corrida 5M • O{' '}
                  <span className="text-amber-300 font-medium">Desafio Diário</span> exige conta
                  cadastrada.
                </p>

                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-slate-800" />
                  <span className="px-3 text-[11px] uppercase tracking-wider text-slate-500">
                    ou com conta
                  </span>
                  <div className="flex-1 border-t border-slate-800" />
                </div>

                <div className="grid grid-cols-2 rounded-xl bg-slate-950 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setError(null);
                      setFieldErrors({});
                    }}
                    className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                      tab === 'login'
                        ? 'bg-slate-800 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setError(null);
                      setFieldErrors({});
                    }}
                    className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                      tab === 'register'
                        ? 'bg-slate-800 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
                  >
                    <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                  {tab === 'login' ? (
                    <div>
                      <label
                        htmlFor="identifier"
                        className="block text-xs font-medium text-slate-300 mb-1"
                      >
                        Usuário ou E-mail
                      </label>
                      <input
                        id="identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none transition"
                        placeholder="yandev ou voce@exemplo.com"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label
                            htmlFor="username"
                            className="text-xs font-medium text-slate-300"
                          >
                            Nome de Usuário <span className="text-slate-500">(único)</span>
                          </label>
                          {username.trim().length >= 3 && !usernameError && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                              <Check className="h-3 w-3" /> Formato válido
                            </span>
                          )}
                        </div>
                        <input
                          id="username"
                          type="text"
                          required
                          minLength={3}
                          maxLength={24}
                          autoComplete="username"
                          value={username}
                          onBlur={() => setTouched((t) => ({ ...t, username: true }))}
                          onChange={(e) => {
                            setUsername(e.target.value);
                            setFieldErrors((f) => ({ ...f, username: undefined }));
                          }}
                          className={`w-full rounded-xl border bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition ${
                            (touched.username || fieldErrors.username) && usernameError
                              ? 'border-rose-500/70 focus:border-rose-400'
                              : 'border-slate-700 focus:border-emerald-500'
                          }`}
                          placeholder="ex.: yandev_01"
                        />
                        {(touched.username || fieldErrors.username) && usernameError ? (
                          <p className="mt-1 text-[11px] text-rose-400">{usernameError}</p>
                        ) : (
                          <p className="mt-1 text-[11px] text-slate-500">
                            3–24 caracteres (letras, números, _ ou -). Exibido no Ranking Global.
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="email" className="text-xs font-medium text-slate-300">
                            E-mail <span className="text-slate-500">(único)</span>
                          </label>
                          {email.trim().length > 0 && !emailError && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                              <Check className="h-3 w-3" /> Válido
                            </span>
                          )}
                        </div>
                        <input
                          id="email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setFieldErrors((f) => ({ ...f, email: undefined }));
                          }}
                          className={`w-full rounded-xl border bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition ${
                            (touched.email || fieldErrors.email) && emailError
                              ? 'border-rose-500/70 focus:border-rose-400'
                              : 'border-slate-700 focus:border-emerald-500'
                          }`}
                          placeholder="voce@exemplo.com"
                        />
                        {(touched.email || fieldErrors.email) && emailError && (
                          <p className="mt-1 text-[11px] text-rose-400">{emailError}</p>
                        )}
                      </div>
                    </>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="password" className="text-xs font-medium text-slate-300">
                        Senha
                      </label>
                      {tab === 'register' && password.length > 0 && (
                        <span className={`text-[11px] font-semibold ${strength.textCls}`}>
                          Força: {strength.label}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`w-full rounded-xl border bg-slate-950 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition ${
                          tab === 'register' && touched.password && !passwordLengthOk
                            ? 'border-rose-500/70 focus:border-rose-400'
                            : 'border-slate-700 focus:border-emerald-500'
                        }`}
                        placeholder="Mínimo 8 caracteres"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {tab === 'register' && password.length > 0 && (
                      <div className="mt-1.5 grid grid-cols-3 gap-1">
                        {[1, 2, 3].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1 rounded-full transition-colors ${
                              strength.score >= lvl ? strength.barCls : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                    {tab === 'register' && touched.password && !passwordLengthOk && (
                      <p className="mt-1 text-[11px] text-rose-400">
                        A senha deve ter pelo menos 8 caracteres.
                      </p>
                    )}
                  </div>

                  {tab === 'register' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="confirmPassword"
                          className="text-xs font-medium text-slate-300"
                        >
                          Confirmar Senha
                        </label>
                        {passwordsMatch && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Conferem
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="confirmPassword"
                          type={showConfirm ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className={`w-full rounded-xl border bg-slate-950 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition ${
                            (touched.confirmPassword || confirmPassword.length > 0) &&
                            confirmPassword.length > 0 &&
                            !passwordsMatch
                              ? 'border-rose-500/70 focus:border-rose-400'
                              : passwordsMatch
                                ? 'border-emerald-500/60 focus:border-emerald-400'
                                : 'border-slate-700 focus:border-emerald-500'
                          }`}
                          placeholder="Digite a senha novamente"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirm((v) => !v)}
                          aria-label={
                            showConfirm
                              ? 'Ocultar confirmação de senha'
                              : 'Mostrar confirmação de senha'
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                        >
                          {showConfirm ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {(touched.confirmPassword || confirmPassword.length > 0) &&
                        confirmPassword.length > 0 &&
                        !passwordsMatch && (
                          <p className="mt-1 text-[11px] text-rose-400">
                            As senhas não coincidem.
                          </p>
                        )}
                    </div>
                  )}

                  {tab === 'register' && (
                    <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 flex items-center gap-2 text-[11px] text-slate-400">
                      <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>
                        Senha criptografada com Argon2. Usuário e e-mail são exclusivos por conta.
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || (tab === 'register' && !canSubmitRegister)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    {busy
                      ? 'Aguarde...'
                      : tab === 'login'
                        ? 'Entrar na Conta'
                        : 'Criar Conta e Jogar'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
