import { useEffect, useState } from 'react';
import init, { engine_version } from './wasm/engine_wasm';

export default function App() {
  const [version, setVersion] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    init()
      .then(() => setVersion(engine_version()))
      .catch((err) => setError(String(err)));
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-8 py-6 text-center shadow-lg">
        <h1 className="text-2xl font-bold tracking-tight">Imobiliário Idle</h1>
        <p className="mt-2 text-sm text-slate-400">
          {error
            ? `Erro ao carregar WASM: ${error}`
            : version === null
              ? 'Carregando engine WASM...'
              : `Engine WASM carregada (v${version})`}
        </p>
      </div>
    </main>
  );
}
