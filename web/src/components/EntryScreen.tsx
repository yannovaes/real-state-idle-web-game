import { useState, type FormEvent } from 'react';
import {
  Building2,
  BookOpen,
  Calendar,
  Flame,
  Cpu,
  LogOut,
  Play,
  ShieldCheck,
  Sparkles,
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

export function EntryScreen({
  user,
  authChecking,
  wasmReady,
  engineVersion,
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleError = (err: unknown) => {
    if (err instanceof ApiError) {
      setError(formatErrorMessage(err.code));
    } else {
      setError('Não foi possível conectar ao servidor. Tente novamente ou use o Modo Demo Offline.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        await onLogin(identifier, password);
      } else {
        await onRegister(username, email, password);
      }
      setPassword('');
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight leading-none">Imobiliário Idle</h1>
              <p className="text-xs text-slate-400 mt-0.5">Simulador Econômico • 40 Trimestres</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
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
              Tutorial
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              {wasmReady ? `WASM v${engineVersion}` : 'Carregando WASM...'}
            </span>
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

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 lg:py-12 grid gap-8 lg:grid-cols-12 items-start">
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Simulação 100% determinística em Rust + WebAssembly
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Transforme R$ 500 mil em um império imobiliário em 10 anos.
            </h2>
            <p className="text-slate-400 leading-relaxed">
              Leia as manchetes do Jornal Diário, equilibre fit demográfico em 5 cidades, gerencie
              reformas contra processos judiciais e sobreviva à inflação de 1%/trimestre, enchentes
              e apertos monetários.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Meta de Vitória
              </p>
              <p className="mt-1 text-sm text-slate-300">
                Termine o Trimestre 40 acima de <strong className="text-white">R$ 500.000</strong>.
                Abaixo de <strong className="text-rose-400">R$ 300.000</strong> é falência imediata.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Anti-Cheat por Replay
              </p>
              <p className="mt-1 text-sm text-slate-300">
                A partida roda instantaneamente no seu navegador via WASM e é re-simulada bit a bit
                no servidor antes de entrar no ranking.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
                <WifiOff className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Quer testar sem criar conta?</p>
                <p className="text-xs text-slate-400">
                  O Modo Demo roda 100% offline no navegador (não registra no ranking global).
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!wasmReady}
              onClick={onStartDemo}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50 transition cursor-pointer"
            >
              <Play className="h-4 w-4 text-emerald-400" />
              Jogar Demo Offline
            </button>
              <button
                type="button"
                disabled={!wasmReady}
                onClick={onStartDemoRush}
                className="w-full rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-rose-200 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5 text-rose-400" />
                Testar Corrida 5M (Offline / Demo)
              </button>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div
            className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl"
            onMouseEnter={prewarmApi}
            onFocus={prewarmApi}
          >
            {authChecking ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Verificando sessão...
              </div>
            ) : user ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <p className="text-xs text-slate-400">Conectado como</p>
                    <p className="text-lg font-bold text-white flex items-center gap-2">
                      {user.username}
                      {user.is_guest && (
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          Visitante
                        </span>
                      )}
                    </p>
                  </div>
                  <Trophy className="h-6 w-6 text-amber-400" />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={!wasmReady || startingMatch}
                    onClick={() => handleStartRanked('standard')}
                    className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-3.5 text-left text-slate-950 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm flex items-center gap-2">
                        <Play className="h-4 w-4 fill-current" />
                        {startingMatch ? 'Iniciando partida...' : 'Nova Partida Ranqueada'}
                      </span>
                      <span className="text-xs font-semibold opacity-80">Standard</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-900/80">
                      Seed exclusiva assinada pelo servidor • Vale para o Ranking Global.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!wasmReady || startingMatch}
                    onClick={() => handleStartRanked('daily')}
                    className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 px-4 py-3.5 text-left text-amber-100 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm flex items-center gap-2 text-amber-300">
                        <Calendar className="h-4 w-4" />
                        Desafio Diário
                      </span>
                      <span className="text-xs font-semibold text-amber-300/80">Seed do Dia</span>
                    </div>
                    <p className="mt-1 text-xs text-amber-100/75">
                      Todos os jogadores enfrentam o mesmo mercado e os mesmos eventos hoje.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!wasmReady || startingMatch}
                    onClick={() => handleStartRanked('rush_5m')}
                    className="w-full rounded-xl border border-rose-500/45 bg-rose-500/12 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-3.5 text-left text-rose-100 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm flex items-center gap-2 text-rose-300">
                        <Flame className="h-4 w-4" />
                        Corrida 5M (Endless)
                      </span>
                      <span className="text-xs font-semibold text-rose-300/80">10× • Menor Trim.</span>
                    </div>
                    <p className="mt-1 text-xs text-rose-100/75">
                      Sem limite de tempo: atinja R$ 5.000.000 no menor nº de trimestres • Abaixo de R$ 300k quebra na hora.
                    </p>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg font-bold text-white">Entrar para o Ranking</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Entre com 1 clique como visitante ou crie uma conta para salvar seu nome.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGuest}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-3 text-sm font-bold text-slate-950 transition cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  {busy ? 'Conectando...' : 'Entrar como Visitante (1 clique)'}
                </button>

                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-slate-800" />
                  <span className="px-3 text-xs text-slate-500">ou com conta</span>
                  <div className="flex-1 border-t border-slate-800" />
                </div>

                <div className="grid grid-cols-2 rounded-lg bg-slate-950 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setError(null);
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition cursor-pointer ${
                      tab === 'login'
                        ? 'bg-slate-800 text-white'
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
                    }}
                    className={`rounded-md py-1.5 text-xs font-semibold transition cursor-pointer ${
                      tab === 'register'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                  {tab === 'login' ? (
                    <div>
                      <label htmlFor="identifier" className="block text-xs font-medium text-slate-300 mb-1">
                        Usuário ou E-mail
                      </label>
                      <input
                        id="identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                        placeholder="yandev"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label htmlFor="username" className="block text-xs font-medium text-slate-300 mb-1">
                          Nome de Usuário
                        </label>
                        <input
                          id="username"
                          type="text"
                          required
                          minLength={3}
                          maxLength={24}
                          autoComplete="username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                          placeholder="yandev"
                        />
                      </div>
                      <div>
                        <label htmlFor="email" className="block text-xs font-medium text-slate-300 mb-1">
                          E-mail
                        </label>
                        <input
                          id="email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                          placeholder="voce@exemplo.com"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label htmlFor="password" className="block text-xs font-medium text-slate-300 mb-1">
                      Senha
                    </label>
                    <input
                      id="password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      placeholder="Mínimo 8 caracteres"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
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
