import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  ApiError,
  getStoredToken,
  prewarmApi,
  setStoredToken,
  type SubmitScoreResponse,
  type UserPublic,
} from '../lib/api';
import {
  GameSession,
  getEngineVersion,
  initEngine,
  type Action,
  type CityId,
  type GameMode,
  type GameSnapshot,
  type PropertyScale, 
  type PropertyType,
} from '../lib/engine';
import { formatErrorMessage } from '../lib/format';

const ACTIVE_MATCH_KEY = 'imob_idle_active_match';

export interface CycleHistoryPoint {
  cycle: number;
  netWorth: number;
  cash: number;
  debt: number;
  realEstate: number;
  cities: Record<CityId, number>;
}

export interface AffectedPropertyRef {
  id: number;
  city: CityId;
  prop_type: PropertyType;
  scale: PropertyScale;
  condition: number;
}

export interface LastCycleTransition {
  fromCycle: number;
  toCycle: number;
  vacated: AffectedPropertyRef[];
  reRented: AffectedPropertyRef[];
  removedByCycle: AffectedPropertyRef[];
  crossedBelow60: AffectedPropertyRef[];
  crossedBelow40: AffectedPropertyRef[];
}

export interface PersistedMatch {
  seedHex: string;
  mode: GameMode;
  isDemo: boolean;
  matchToken: string | null;
  matchId: string | null;
  challengeDate: string | null;
  engineVersion: number;
  actions: Action[];
  submitted: boolean;
  ownerUserId: string | null;
}

export type SubmissionState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'submitted'; result: SubmitScoreResponse | null }
  | { status: 'error'; message: string; canRetry: boolean };

function randomHex64(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function pointFromSnapshot(snap: GameSnapshot): CycleHistoryPoint {
  const realEstateCents = snap.properties.reduce((acc, p) => acc + p.market_value_cents, 0);
  const cities = {} as Record<CityId, number>;
  for (const c of snap.cities) {
    cities[c.id] = Number((c.price_mult_bps / 10_000).toFixed(3));
  }
  return {
    cycle: snap.cycle,
    netWorth: Math.round(snap.net_worth_cents / 100),
    cash: Math.round(snap.cash_cents / 100),
    debt: Math.round(snap.debt_cents / 100),
    realEstate: Math.round(realEstateCents / 100),
    cities,
  };
}

function upsertHistoryPoint(
  prev: CycleHistoryPoint[],
  snap: GameSnapshot,
): CycleHistoryPoint[] {
  const nextPoint = pointFromSnapshot(snap);
  if (prev.length === 0) return [nextPoint];
  const last = prev[prev.length - 1];
  if (last.cycle === nextPoint.cycle) {
    return [...prev.slice(0, -1), nextPoint];
  }
  return [...prev, nextPoint];
}

function computeTransition(prev: GameSnapshot, next: GameSnapshot): LastCycleTransition {
  const prevById = new Map(prev.properties.map((p) => [p.id, p]));
  const nextById = new Map(next.properties.map((p) => [p.id, p]));

  const vacated: AffectedPropertyRef[] = [];
  const reRented: AffectedPropertyRef[] = [];
  const removedByCycle: AffectedPropertyRef[] = [];
  const crossedBelow60: AffectedPropertyRef[] = [];
  const crossedBelow40: AffectedPropertyRef[] = [];

  for (const oldProp of prev.properties) {
    const cur = nextById.get(oldProp.id);
    if (!cur) {
      removedByCycle.push({
        id: oldProp.id,
        city: oldProp.city,
        prop_type: oldProp.prop_type,
        scale: oldProp.scale,
        condition: oldProp.condition,
      });
      continue;
    }

    const ref: AffectedPropertyRef = {
      id: cur.id,
      city: cur.city,
      prop_type: cur.prop_type,
      scale: cur.scale,
      condition: cur.condition,
    };

    if (oldProp.status === 'rented' && cur.status === 'vacant') {
      vacated.push(ref);
    } else if (oldProp.status === 'vacant' && cur.status === 'rented') {
      reRented.push(ref);
    }

    if (oldProp.condition > 40 && cur.condition <= 40) {
      crossedBelow40.push(ref);
    } else if (oldProp.condition > 60 && cur.condition <= 60 && cur.condition > 40) {
      crossedBelow60.push(ref);
    }
  }

  // Garante que imóveis novos que por acaso entrem já abaixo do limite não quebrem nada
  void prevById;

  return {
    fromCycle: prev.cycle,
    toCycle: next.cycle,
    vacated,
    reRented,
    removedByCycle,
    crossedBelow60,
    crossedBelow40,
  };
}

function replayWithHistory(
  seedHex: string,
  mode: GameMode,
  actions: Action[],
): {
  session: GameSession;
  snapshot: GameSnapshot;
  history: CycleHistoryPoint[];
  lastTransition: LastCycleTransition | null;
} {
  const session = GameSession.create(seedHex, mode);
  try {
    let snap = session.snapshot();
    let history: CycleHistoryPoint[] = [pointFromSnapshot(snap)];
    let lastTransition: LastCycleTransition | null = null;
    for (const action of actions) {
      const prev = snap;
      snap = session.apply(action);
      history = upsertHistoryPoint(history, snap);
      if (action.type === 'advance_cycle') {
        lastTransition = computeTransition(prev, snap);
      }
    }
    return { session, snapshot: snap, history, lastTransition };
  } catch (err) {
    session.free();
    throw err;
  }
}

function loadPersistedMatch(): PersistedMatch | null {
  try {
    const raw = localStorage.getItem(ACTIVE_MATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedMatch>;
    if (!parsed.seedHex || !parsed.mode || !Array.isArray(parsed.actions)) {
      return null;
    }
    return {
      seedHex: parsed.seedHex,
      mode: parsed.mode,
      isDemo: Boolean(parsed.isDemo),
      matchToken: parsed.matchToken ?? null,
      matchId: parsed.matchId ?? null,
      challengeDate: parsed.challengeDate ?? null,
      engineVersion: parsed.engineVersion ?? 1,
      actions: parsed.actions,
      submitted: Boolean(parsed.submitted),
      ownerUserId: parsed.ownerUserId ?? null,
    };
  } catch {
    return null;
  }
}

function savePersistedMatch(match: PersistedMatch | null): void {
  if (!match) {
    localStorage.removeItem(ACTIVE_MATCH_KEY);
    return;
  }
  localStorage.setItem(ACTIVE_MATCH_KEY, JSON.stringify(match));
}

export function useGameSession() {
  const sessionRef = useRef<GameSession | null>(null);
  const matchRef = useRef<PersistedMatch | null>(null);
  const snapshotRef = useRef<GameSnapshot | null>(null);

  const [wasmReady, setWasmReady] = useState(false);
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [engineVersion, setEngineVersion] = useState<number>(1);
  const [versionMismatch, setVersionMismatch] = useState<number | null>(null);

  const [user, setUser] = useState<UserPublic | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getStoredToken()));

  const [matchMeta, setMatchMeta] = useState<PersistedMatch | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [history, setHistory] = useState<CycleHistoryPoint[]>([]);
  const [lastTransition, setLastTransition] = useState<LastCycleTransition | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [submission, setSubmission] = useState<SubmissionState>({ status: 'idle' });

  const replaceSession = useCallback(
    (
      nextSession: GameSession | null,
      meta: PersistedMatch | null,
      initialSnap?: GameSnapshot | null,
      initialHistory?: CycleHistoryPoint[],
      initialTransition: LastCycleTransition | null = null,
    ) => {
      if (sessionRef.current) {
        sessionRef.current.free();
      }
      sessionRef.current = nextSession;
      matchRef.current = meta;
      setMatchMeta(meta);
      savePersistedMatch(meta);
      const snap =
        initialSnap !== undefined ? initialSnap : nextSession ? nextSession.snapshot() : null;
      snapshotRef.current = snap;
      setSnapshot(snap);
      setHistory(initialHistory ?? (snap ? [pointFromSnapshot(snap)] : []));
      setLastTransition(initialTransition);
      setActionError(null);
    },
    [],
  );

  const submitCurrentScore = useCallback(async (meta: PersistedMatch) => {
    if (meta.isDemo || !meta.matchToken || meta.submitted) return;
    setSubmission({ status: 'submitting' });
    try {
      const res = await api.submitScore(meta.matchToken, meta.engineVersion, meta.actions);
      const updated: PersistedMatch = { ...meta, submitted: true };
      matchRef.current = updated;
      setMatchMeta(updated);
      savePersistedMatch(updated);
      setSubmission({ status: 'submitted', result: res });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'engine_version_mismatch') {
          setVersionMismatch(err.expectedEngineVersion ?? meta.engineVersion + 1);
          setSubmission({
            status: 'error',
            message: formatErrorMessage(err.code),
            canRetry: false,
          });
          return;
        }
        if (err.code === 'match_already_submitted') {
          const updated: PersistedMatch = { ...meta, submitted: true };
          matchRef.current = updated;
          setMatchMeta(updated);
          savePersistedMatch(updated);
          setSubmission({ status: 'submitted', result: null });
          return;
        }
        setSubmission({
          status: 'error',
          message: formatErrorMessage(err.code),
          canRetry: err.status >= 500 || err.status === 401,
        });
      } else {
        setSubmission({
          status: 'error',
          message: 'Falha de conexão ao enviar o placar. Seus dados continuam salvos localmente.',
          canRetry: true,
        });
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    initEngine()
      .then(() => {
        if (cancelled) return;
        const ver = getEngineVersion();
        setEngineVersion(ver);
        setWasmReady(true);

        const saved = loadPersistedMatch();
        if (saved && saved.engineVersion === ver) {
          try {
            const restored = replayWithHistory(saved.seedHex, saved.mode, saved.actions);
            replaceSession(
              restored.session,
              saved,
              restored.snapshot,
              restored.history,
              restored.lastTransition,
            );
            if (restored.snapshot.status !== 'active' && !saved.isDemo) {
              if (saved.submitted) {
                setSubmission({ status: 'submitted', result: null });
              } else {
                void submitCurrentScore(saved);
              }
            }
          } catch {
            savePersistedMatch(null);
          }
        } else if (saved) {
          savePersistedMatch(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setWasmError(String(err));
      });

    return () => {
      cancelled = true;
      if (sessionRef.current) {
        sessionRef.current.free();
        sessionRef.current = null;
      }
    };
  }, [replaceSession, submitCurrentScore]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    prewarmApi();
    let cancelled = false;
    api
      .me()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          setStoredToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await api.login(identifier, password);
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    const res = await api.register(username, email, password);
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const loginAsGuest = useCallback(async () => {
    const res = await api.guest();
    setStoredToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    if (matchRef.current && !matchRef.current.isDemo) {
      replaceSession(null, null, null, [], null);
      setSubmission({ status: 'idle' });
    }
  }, [replaceSession]);

  const startDemoMatch = useCallback(
    (mode: GameMode = 'standard') => {
      if (!wasmReady) return;
      const seedHex = randomHex64();
      const session = GameSession.create(seedHex, mode);
      const snap = session.snapshot();
      const meta: PersistedMatch = {
        seedHex,
        mode,
        isDemo: true,
        matchToken: null,
        matchId: null,
        challengeDate: null,
        engineVersion,
        actions: [],
        submitted: false,
        ownerUserId: null,
      };
      setSubmission({ status: 'idle' });
      replaceSession(session, meta, snap, [pointFromSnapshot(snap)], null);
    },
    [engineVersion, replaceSession, wasmReady],
  );

  const startRankedMatch = useCallback(
    async (mode: GameMode) => {
      if (!wasmReady) return;
      setStartingMatch(true);
      setActionError(null);
      try {
        const res = await api.startMatch(mode);
        if (res.engine_version !== engineVersion) {
          setVersionMismatch(res.engine_version);
          throw new ApiError(409, 'engine_version_mismatch', res.engine_version);
        }
        const session = GameSession.create(res.seed_hex, res.mode);
        const snap = session.snapshot();
        const meta: PersistedMatch = {
          seedHex: res.seed_hex,
          mode: res.mode,
          isDemo: false,
          matchToken: res.match_token,
          matchId: res.match_id,
          challengeDate: res.challenge_date,
          engineVersion: res.engine_version,
          actions: [],
          submitted: false,
          ownerUserId: user?.id ?? null,
        };
        setSubmission({ status: 'idle' });
        replaceSession(session, meta, snap, [pointFromSnapshot(snap)], null);
      } finally {
        setStartingMatch(false);
      }
    },
    [engineVersion, replaceSession, user?.id, wasmReady],
  );

  const dispatch = useCallback(
    (action: Action): boolean => {
      const session = sessionRef.current;
      const meta = matchRef.current;
      const prevSnap = snapshotRef.current;
      if (!session || !meta) return false;

      try {
        const nextSnap = session.apply(action);
        const nextActions = [...meta.actions, action];
        const nextMeta: PersistedMatch = { ...meta, actions: nextActions };
        matchRef.current = nextMeta;
        snapshotRef.current = nextSnap;
        setMatchMeta(nextMeta);
        savePersistedMatch(nextMeta);
        setSnapshot(nextSnap);
        setHistory((prev) => upsertHistoryPoint(prev, nextSnap));
        if (action.type === 'advance_cycle' && prevSnap) {
          setLastTransition(computeTransition(prevSnap, nextSnap));
        }
        setActionError(null);

        if (nextSnap.status !== 'active' && !nextMeta.isDemo) {
          void submitCurrentScore(nextMeta);
        }
        return true;
      } catch (err) {
        const code = err instanceof Error ? err.message : String(err);
        setActionError(formatErrorMessage(code));
        return false;
      }
    },
    [submitCurrentScore],
  );

  const retrySubmitScore = useCallback(() => {
    if (matchRef.current) {
      void submitCurrentScore(matchRef.current);
    }
  }, [submitCurrentScore]);

  const leaveMatch = useCallback(() => {
    replaceSession(null, null, null, [], null);
    setSubmission({ status: 'idle' });
  }, [replaceSession]);

  const clearActionError = useCallback(() => setActionError(null), []);

  return {
    wasmReady,
    wasmError,
    engineVersion,
    versionMismatch,
    user,
    authChecking,
    matchMeta,
    snapshot,
    history,
    lastTransition,
    actionError,
    clearActionError,
    startingMatch,
    submission,
    login,
    register,
    loginAsGuest,
    logout,
    startDemoMatch,
    startRankedMatch,
    dispatch,
    retrySubmitScore,
    leaveMatch,
  };
}
