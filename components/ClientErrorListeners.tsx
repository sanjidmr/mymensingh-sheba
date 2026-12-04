'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/client-error-reporting';
import { safeStorage } from '@/lib/safe';

const CHUNK_RECOVERY_KEY = 'mymensingh-sheba-chunk-recovery-v1';

function isChunkLoadFailure(value: unknown): boolean {
  const text =
    value instanceof Error
      ? `${value.name} ${value.message}`
      : typeof value === 'string'
        ? value
        : '';
  return /ChunkLoadError|Loading chunk \d+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
    text
  );
}

export function ClientErrorListeners() {
  useEffect(() => {
    const recoverFromChunkFailure = (failure: unknown) => {
      if (!isChunkLoadFailure(failure)) return;
      if (safeStorage.get(CHUNK_RECOVERY_KEY, 'session')) return;
      if (!safeStorage.set(CHUNK_RECOVERY_KEY, '1', 'session')) return;
      window.location.reload();
    };

    const handleError = (event: ErrorEvent) => {
      reportClientError(event.error ?? event.message, {
        source: 'window.error',
        filename: event.filename,
        line: event.lineno,
        column: event.colno,
      });
      recoverFromChunkFailure(event.error ?? event.message);
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      reportClientError(event.reason, { source: 'unhandledrejection' });
      recoverFromChunkFailure(event.reason);
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  return null;
}
