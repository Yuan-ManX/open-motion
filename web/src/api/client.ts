import { authHeaders } from "./auth.js";

const BASE = "/api";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string, readonly retryAfter?: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export function requestError(error: unknown, tr: (key: string, params?: Record<string, number>) => string, fallback: string) {
  if (error instanceof ApiError && error.status === 429) {
    return error.retryAfter
      ? tr("Too many requests. Try again in {seconds}s.", {seconds: error.retryAfter})
      : tr("Too many requests. Try again shortly.");
  }
  return fallback;
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    signal,
    headers: body
      ? { "Content-Type": "application/json", ...authHeaders() }
      : { ...authHeaders() },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = j.error || msg;
    } catch {
      /* ignore */
    }
    if (res.status === 401) {
      msg = "unauthorized — set your OPENMOTION_API_KEY to access the backend";
    }
    const seconds = Number(res.headers.get("Retry-After"));
    throw new ApiError(res.status, msg, Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const apiGet = <T>(path: string, signal?: AbortSignal): Promise<T> => request<T>("GET", path, undefined, signal);
export const apiPost = <T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => request<T>("POST", path, body, signal);
export const apiPut = <T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => request<T>("PUT", path, body, signal);
export const apiPatch = <T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => request<T>("PATCH", path, body, signal);
export const apiDelete = <T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> => request<T>("DELETE", path, body, signal);
