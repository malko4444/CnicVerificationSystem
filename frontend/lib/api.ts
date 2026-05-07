const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

type FetchOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

/** Thrown when the server returns 402 — plan limit reached or subscription issue. */
export class PlanLimitError extends Error {
  code: string;
  upgrade_url: string;
  limit?: number;
  current_usage?: number;

  constructor(detail: string, code: string, upgrade_url = '/billing', limit?: number, current_usage?: number) {
    super(detail);
    this.name = 'PlanLimitError';
    this.code = code;
    this.upgrade_url = upgrade_url;
    this.limit = limit;
    this.current_usage = current_usage;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: FetchOptions = {}
): Promise<T> {
  const { method = 'GET', body, headers = {} } = opts;
  const init: RequestInit = {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...headers },
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  const res = await fetch(`${BASE_URL}${path}`, init);

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    let errBody: Record<string, unknown> = {};
    try { errBody = await res.json(); message = (errBody.detail as string) || (errBody.message as string) || message; } catch (_) {}

    // 402 — plan limit or billing issue → throw typed error so UI can show upgrade prompt
    if (res.status === 402) {
      throw new PlanLimitError(
        message,
        (errBody.code as string) || 'PLAN_LIMIT_REACHED',
        (errBody.upgrade_url as string) || '/billing',
        errBody.limit as number | undefined,
        errBody.current_usage as number | undefined
      );
    }

    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export default apiFetch;
