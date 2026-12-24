import type { Action, GameMode, GameStatus, RunStats } from './engine';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? 'http://localhost:8080';
const TOKEN_KEY = 'imob_idle_session_jwt';

export class ApiError extends Error {
  status: number;
  code: string;
  expectedEngineVersion?: number;

  constructor(status: number, code: string, expectedEngineVersion?: number) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.expectedEngineVersion = expectedEngineVersion;
  }
}

export interface UserPublic {
  id: string;
  username: string;
  is_guest: boolean;
}

export interface AuthResponse {
  token: string;
  user: UserPublic;
}

export interface StartMatchResponse {
  match_token: string;
  match_id: string;
  seed_hex: string;
  mode: GameMode;
  challenge_date: string | null;
  engine_version: number;
}

export interface SubmitScoreResponse {
  status: string;
  match_id: string;
  final_net_worth_cents: number;
  final_cycle: number;
  outcome: GameStatus;
  actions_count: number;
  stats: RunStats;
}

export interface LeaderboardEntry {
  rank: number;
  score_id: string;
  username: string;
  is_guest: boolean;
  final_net_worth_cents: number;
  final_cycle: number;
  outcome: GameStatus;
  actions_count: number;
  created_at: number;
}

export interface LeaderboardResponse {
  mode: GameMode;
  challenge_date: string | null;
  entries: LeaderboardEntry[];
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

interface FetchConfig {
  retries?: number;
  timeoutMs?: number;
  skipAuth?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  { retries = 3, timeoutMs = 12_000, skipAuth = false }: FetchConfig = {},
): Promise<T> {
  const token = skipAuth ? null : getStoredToken();
  const headers = new Headers(options.headers);
  if (options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);

    try {
      const res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
        signal: ctrl.signal,
      });

      // Cold start ou reinício transitório do container no Railway
      if (res.status >= 502 && res.status <= 504 && attempt < retries) {
        await sleep(600 * 2 ** attempt);
        continue;
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        expected?: number;
      };

      if (!res.ok) {
        throw new ApiError(res.status, data.error ?? `http_${res.status}`, data.expected);
      }

      return data as T;
    } catch (err) {
      lastErr = err;
      if (err instanceof ApiError) {
        throw err;
      }
      if (attempt < retries) {
        await sleep(600 * 2 ** attempt);
        continue;
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('network_error');
}

let warmed = false;

/** Acorda a API discretamente quando o usuário mostra intenção de autenticar. */
export function prewarmApi(): void {
  if (warmed) return;
  warmed = true;
  fetch(`${API_URL}/health`, { method: 'GET' }).catch(() => {
    warmed = false;
  });
}

export const api = {
  register(username: string, email: string, password: string): Promise<AuthResponse> {
    return apiFetch<AuthResponse>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ username, email, password }),
      },
      { skipAuth: true },
    );
  },

  login(identifier: string, password: string): Promise<AuthResponse> {
    return apiFetch<AuthResponse>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      },
      { skipAuth: true },
    );
  },

  guest(): Promise<AuthResponse> {
    return apiFetch<AuthResponse>('/api/auth/guest', { method: 'POST' }, { skipAuth: true });
  },

  me(): Promise<UserPublic> {
    return apiFetch<UserPublic>('/api/auth/me', { method: 'GET' }, { retries: 2 });
  },

  startMatch(mode: GameMode): Promise<StartMatchResponse> {
    return apiFetch<StartMatchResponse>('/api/matches/start', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
  },

  submitScore(
    matchToken: string,
    engineVersion: number,
    actions: Action[],
  ): Promise<SubmitScoreResponse> {
    return apiFetch<SubmitScoreResponse>('/api/scores', {
      method: 'POST',
      body: JSON.stringify({
        match_token: matchToken,
        engine_version: engineVersion,
        actions,
      }),
    });
  },

  getLeaderboard(mode: GameMode, date?: string, limit = 50): Promise<LeaderboardResponse> {
    const params = new URLSearchParams({ mode, limit: String(limit) });
    if (date) params.set('date', date);
    return apiFetch<LeaderboardResponse>(`/api/leaderboard?${params.toString()}`, {
      method: 'GET',
    });
  },
};

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
