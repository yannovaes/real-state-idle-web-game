import { useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Dashboard } from './components/Dashboard';
import { EntryScreen } from './components/EntryScreen';
import { LeaderboardModal } from './components/LeaderboardModal';
import { TutorialModal } from './components/TutorialModal';
import { useGameSession } from './hooks/useGameSession';
import type { GameMode } from './lib/engine';

export default function App() {
  const game = useGameSession();
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardMode, setLeaderboardMode] = useState<GameMode>('standard');
  const [tutorialOpen, setTutorialOpen] = useState(false);

  const openLeaderboard = (mode?: GameMode) => {
    setLeaderboardMode(mode ?? game.matchMeta?.mode ?? 'standard');
    setLeaderboardOpen(true);
  };

  if (game.wasmError) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-rose-500/40 bg-slate-900 p-6 text-center space-y-3">
          <AlertTriangle className="h-8 w-8 text-rose-400 mx-auto" />
          <h1 className="text-lg font-bold">Falha ao carregar o motor WASM</h1>
          <p className="text-xs text-slate-400">{game.wasmError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700 cursor-pointer"
          >
            Recarregar página
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      {game.versionMismatch !== null && (
        <div
          role="alert"
          className="bg-amber-500 text-slate-950 px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-3"
        >
          <span>
            Nova versão da engine disponível (v{game.versionMismatch}). Recarregue para sincronizar
            o WASM com o servidor.
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1 rounded bg-slate-950 px-2.5 py-1 text-white hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Atualizar
          </button>
        </div>
      )}

      {!game.snapshot || !game.matchMeta ? (
        <EntryScreen
          user={game.user}
          authChecking={game.authChecking}
          wasmReady={game.wasmReady}
          engineVersion={game.engineVersion}
          startingMatch={game.startingMatch}
          onLogin={game.login}
          onRegister={game.register}
          onGuest={game.loginAsGuest}
          onLogout={game.logout}
          onStartRanked={game.startRankedMatch}
          onStartDemo={() => game.startDemoMatch('standard')}
          onStartDemoRush={() => game.startDemoMatch('rush_5m')}
          onOpenLeaderboard={() => openLeaderboard('standard')}
          onOpenTutorial={() => setTutorialOpen(true)}
        />
      ) : (
        <Dashboard
          snapshot={game.snapshot}
          matchMeta={game.matchMeta}
          history={game.history}
          lastTransition={game.lastTransition}
          actionError={game.actionError}
          submission={game.submission}
          onAction={game.dispatch}
          onClearError={game.clearActionError}
          onRetrySubmit={game.retrySubmitScore}
          onOpenLeaderboard={() => openLeaderboard(game.matchMeta?.mode ?? 'standard')}
          onOpenTutorial={() => setTutorialOpen(true)}
          onLeave={game.leaveMatch}
        />
      )}

      <LeaderboardModal
        open={leaderboardOpen}
        initialMode={leaderboardMode}
        currentUsername={game.user?.username ?? null}
        onClose={() => setLeaderboardOpen(false)}
      />

      <TutorialModal isOpen={tutorialOpen} onClose={() => setTutorialOpen(false)} />
    </>
  );
}
