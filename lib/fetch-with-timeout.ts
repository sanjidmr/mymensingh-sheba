export const REQUEST_TIMEOUT_MESSAGE =
  'অনুরোধটি সম্পন্ন হতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।';

export interface TransientAuthRefreshFailure {
  kind: 'network' | 'timeout' | 'server' | 'rate_limit';
  status?: number;
  occurredAt: number;
}

let lastAuthRefreshFailure: TransientAuthRefreshFailure | null = null;
const SLOW_REQUEST_THRESHOLD_MS =
  process.env.NEXT_PHASE === 'phase-production-build' ? 30_000 : 3_000;
const SLOW_REQUEST_LOG_INTERVAL_MS = 60_000;
const loggedRequestAt = new Map<string, number>();

export function getRecentAuthRefreshFailure(
  maxAgeMs = 60_000
): TransientAuthRefreshFailure | null {
  if (!lastAuthRefreshFailure) return null;
  if (Date.now() - lastAuthRefreshFailure.occurredAt > maxAgeMs) {
    lastAuthRefreshFailure = null;
    return null;
  }
  return lastAuthRefreshFailure;
}

function getRequestDetails(input: RequestInfo | URL, init?: RequestInit) {
  try {
    const url = new URL(
      typeof Request !== 'undefined' && input instanceof Request ? input.url : String(input),
      typeof window === 'undefined' ? 'http://localhost' : window.location.origin
    );
    return {
      route: url.pathname,
      method: (
        init?.method ??
        (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
      ).toUpperCase(),
    };
  } catch {
    return { route: 'unknown', method: (init?.method ?? 'GET').toUpperCase() };
  }
}

function isAuthRefreshRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  try {
    const url = new URL(
      typeof Request !== 'undefined' && input instanceof Request ? input.url : String(input),
      typeof window === 'undefined' ? 'http://localhost' : window.location.origin
    );
    const method = getRequestDetails(input, init).method;
    return (
      method === 'POST' &&
      url.pathname.endsWith('/auth/v1/token') &&
      url.searchParams.get('grant_type') === 'refresh_token'
    );
  } catch {
    return false;
  }
}

function logRequestOutcome(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  durationMs: number,
  outcome: { status?: number; error?: unknown }
): void {
  if (typeof window !== 'undefined') return;
  const details = getRequestDetails(input, init);
  const now = Date.now();
  const logKey = `${details.method}:${details.route}`;
  if ((loggedRequestAt.get(logKey) ?? 0) > now - SLOW_REQUEST_LOG_INTERVAL_MS) return;
  loggedRequestAt.set(logKey, now);
  for (const [key, loggedAt] of loggedRequestAt) {
    if (loggedAt <= now - SLOW_REQUEST_LOG_INTERVAL_MS) loggedRequestAt.delete(key);
  }
  const candidate =
    outcome.error && typeof outcome.error === 'object'
      ? (outcome.error as { message?: unknown; name?: unknown })
      : null;
  const event = {
    event: outcome.error ? 'upstream.request_failed' : 'upstream.request_slow_or_failed',
    ...details,
    status: outcome.status,
    durationMs,
    ...(outcome.error
      ? {
          errorName: typeof candidate?.name === 'string' ? candidate.name : undefined,
          reason: typeof candidate?.message === 'string' ? candidate.message : String(outcome.error),
        }
      : {}),
  };
  console[outcome.error || (outcome.status ?? 0) >= 500 ? 'error' : 'warn'](
    JSON.stringify(event)
  );
}

function getTimeoutMs(input: RequestInfo | URL, init: RequestInit | undefined, requested: number) {
  const { route } = getRequestDetails(input, init);
  if (requested !== 20_000) return requested;
  if (/\/auth\/v1\/user\/?$/.test(route)) return 12_000;
  if (/\/auth\/v1\//.test(route)) return 15_000;
  if (/\/rest\/v1\/rpc\//.test(route)) return 20_000;
  if (/\/rest\/v1\//.test(route)) return 15_000;
  return requested;
}

function waitBeforeRetry(attempt: number, signal?: AbortSignal): Promise<void> {
  const delayMs = 250 * 2 ** attempt + Math.floor(Math.random() * 250);
  return new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(signal?.reason ?? new DOMException('Request aborted', 'AbortError'));
    };
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Request aborted', 'AbortError'));
      return;
    }
    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, delayMs);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 20_000
): Promise<Response> {
  const startedAt = Date.now();
  const effectiveTimeoutMs = getTimeoutMs(input, init, timeoutMs);
  const sourceSignal =
    init?.signal ??
    (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
  const method = getRequestDetails(input, init).method;
  const canRetry = method === 'GET';
  const isAuthRefresh = isAuthRefreshRequest(input, init);
  return (async () => {
    for (let attempt = 0; ; attempt += 1) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const abortFromSource = () => controller?.abort(sourceSignal?.reason);
      let timedOut = false;
      const timeoutId = controller
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, effectiveTimeoutMs)
        : undefined;
      const requestSignal = controller?.signal ?? sourceSignal;
      let shouldRetry = false;
      try {
        if (sourceSignal?.aborted) {
          abortFromSource();
          throw sourceSignal.reason ?? new DOMException('Request aborted', 'AbortError');
        }
        sourceSignal?.addEventListener('abort', abortFromSource, { once: true });
        const response = await fetch(input, { ...init, signal: requestSignal });
        if (isAuthRefresh) {
          if (response.status === 429) {
            lastAuthRefreshFailure = {
              kind: 'rate_limit',
              status: response.status,
              occurredAt: Date.now(),
            };
          } else if (response.status >= 500) {
            lastAuthRefreshFailure = {
              kind: 'server',
              status: response.status,
              occurredAt: Date.now(),
            };
          } else {
            lastAuthRefreshFailure = null;
          }
        }
        if (
          canRetry &&
          attempt < 1 &&
          [429, 502, 503, 504].includes(response.status) &&
          !sourceSignal?.aborted
        ) {
          shouldRetry = true;
        } else {
          const durationMs = Date.now() - startedAt;
          if (response.status >= 500 || durationMs >= SLOW_REQUEST_THRESHOLD_MS) {
            logRequestOutcome(input, init, durationMs, { status: response.status });
          }
          return response;
        }
      } catch (error: unknown) {
        let requestError = error;
        if (timedOut) {
          if (isAuthRefresh) {
            lastAuthRefreshFailure = { kind: 'timeout', occurredAt: Date.now() };
          }
          const timeoutError = new Error(REQUEST_TIMEOUT_MESSAGE);
          timeoutError.name = 'TimeoutError';
          requestError = timeoutError;
        }
        if (sourceSignal?.aborted) throw error;
        if (isAuthRefresh && requestError instanceof TypeError) {
          lastAuthRefreshFailure = { kind: 'network', occurredAt: Date.now() };
        }
        if (canRetry && attempt < 1 && (timedOut || requestError instanceof TypeError)) {
          shouldRetry = true;
        } else {
          logRequestOutcome(input, init, Date.now() - startedAt, { error: requestError });
          throw requestError;
        }
      } finally {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
        sourceSignal?.removeEventListener('abort', abortFromSource);
      }
      if (shouldRetry) await waitBeforeRetry(attempt, sourceSignal);
    }
  })()
}

export function isAbortError(error: unknown): boolean {
  if (typeof error === 'string') {
    return error.includes('AbortError') || error.includes('signal is aborted');
  }
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; message?: unknown };
  return candidate.name === 'AbortError' ||
    (typeof candidate.message === 'string' &&
      (candidate.message.includes('AbortError') || candidate.message.includes('signal is aborted')));
}

export function isTimeoutError(error: unknown): boolean {
  if (typeof error === 'string') {
    return error.includes(REQUEST_TIMEOUT_MESSAGE) || error.includes('TimeoutError');
  }
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; message?: unknown };
  return candidate.name === 'TimeoutError' ||
    (typeof candidate.message === 'string' &&
      (candidate.message.includes(REQUEST_TIMEOUT_MESSAGE) || candidate.message.includes('TimeoutError')));
}
