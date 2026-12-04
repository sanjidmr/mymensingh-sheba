export function isRetryableAuthVerificationError(error: unknown): boolean {
  const visited = new Set<object>();
  let current: unknown = error;

  while (current && typeof current === 'object' && !visited.has(current)) {
    visited.add(current);
    const candidate = current as {
      cause?: unknown;
      message?: unknown;
      name?: unknown;
      status?: unknown;
    };

    if (
      candidate.name === 'AuthRetryableFetchError' ||
      candidate.name === 'TimeoutError' ||
      candidate.name === 'AbortError' ||
      (candidate.name === 'TypeError' &&
        typeof candidate.message === 'string' &&
        /\b(fetch|network|socket|connection|abort)\b/i.test(candidate.message)) ||
      candidate.status === 429 ||
      (typeof candidate.status === 'number' && candidate.status >= 500) ||
      (typeof candidate.message === 'string' &&
        /\b(fetch failed|failed to fetch|network|timeout|timed out|temporarily unavailable)\b/i.test(candidate.message))
    ) {
      return true;
    }
    current = candidate.cause;
  }

  return false;
}
