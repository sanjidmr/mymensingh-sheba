import type { SupabaseClient, User } from '@supabase/supabase-js';
import { isConfirmedInvalidSessionError } from '../admin/auth-guard-errors.ts';

type VerificationResult =
  | { kind: 'verified'; user: User }
  | { kind: 'invalid' }
  | { kind: 'unavailable' };

const loggedFailureAt = new Map<string, number>();

function logVerificationFailure(stage: string, error: unknown): void {
  const now = Date.now();
  if ((loggedFailureAt.get(stage) ?? 0) > now - 60_000) return;
  loggedFailureAt.set(stage, now);
  const candidate =
    error && typeof error === 'object'
      ? (error as { code?: unknown; name?: unknown; status?: unknown })
      : null;
  console.error(JSON.stringify({
    event: 'auth.request_verification_failed',
    stage,
    code: typeof candidate?.code === 'string' ? candidate.code : undefined,
    name: typeof candidate?.name === 'string' ? candidate.name : undefined,
    status: typeof candidate?.status === 'number' ? candidate.status : undefined,
  }));
}

export async function verifySupabaseUser(
  client: Pick<SupabaseClient, 'auth'>,
  stage: string
): Promise<VerificationResult> {
  try {
    const { data, error } = await client.auth.getUser();
    if (error) {
      if (isConfirmedInvalidSessionError(error)) return { kind: 'invalid' };
      logVerificationFailure(stage, error);
      return { kind: 'unavailable' };
    }
    return data.user
      ? { kind: 'verified', user: data.user }
      : { kind: 'invalid' };
  } catch (error) {
    logVerificationFailure(stage, error);
    return { kind: 'unavailable' };
  }
}
