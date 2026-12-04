import 'server-only';

import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerSideClient, getCachedServerAuth } from '@/lib/supabase/server';
import { getSiteUrl } from '@/lib/site-url';
import { isConfirmedInvalidSessionError } from '@/lib/admin/auth-guard-errors';

function logNewsVerificationFailure(stage: string, error: unknown): void {
  const candidate =
    error && typeof error === 'object'
      ? (error as { code?: unknown; status?: unknown; name?: unknown })
      : null;
  console.error(JSON.stringify({
    event: 'auth.news_verification_failed',
    stage,
    code: typeof candidate?.code === 'string' ? candidate.code : undefined,
    status: typeof candidate?.status === 'number' ? candidate.status : undefined,
    errorName: typeof candidate?.name === 'string' ? candidate.name : undefined,
  }));
}

export type NewsAdminActor = {
  client: NonNullable<Awaited<ReturnType<typeof createServerSideClient>>>;
  userId: string;
};

export type NewsEditorActor = NewsAdminActor & {
  fullName: string;
  canPublish: boolean;
};

export async function getNewsRouteRole(): Promise<'admin' | 'news_editor' | 'other' | null> {
  const { client, user, error: authError } = await getCachedServerAuth();
  if (!client) return null;
  if (authError) {
    if (isConfirmedInvalidSessionError(authError)) return null;
    logNewsVerificationFailure('session', authError);
    throw new Error('Could not verify the news editor session with Supabase.', { cause: authError });
  }
  if (!user) return null;
  const { data: profile, error } = await client
    .from('profiles')
    .select('role, status')
    .eq('id', user.id)
    .maybeSingle();
  if (error) {
    logNewsVerificationFailure('profile', error);
    throw new Error('Could not verify the news editor profile with Supabase.', { cause: error });
  }
  if (!profile || profile.status !== 'active') return 'other';
  if (profile.role === 'admin' || profile.role === 'news_editor') return profile.role;
  return 'other';
}

export async function getVerifiedNewsAdmin(): Promise<NewsAdminActor | null> {
  const { client, user, error: authError } = await getCachedServerAuth();
  if (!client) return null;
  if (authError) {
    if (isConfirmedInvalidSessionError(authError)) return null;
    logNewsVerificationFailure('admin_session', authError);
    throw new Error('Could not verify the news administrator session.', { cause: authError });
  }
  if (!user) return null;

  const { data: profile, error } = await client
    .from('profiles')
    .select('role, status')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    logNewsVerificationFailure('admin_profile', error);
    throw new Error('Could not verify the news administrator profile.', { cause: error });
  }
  if (profile?.role !== 'admin' || profile.status !== 'active') return null;
  return { client, userId: user.id };
}

export async function getActiveNewsEditor(): Promise<NewsEditorActor | null> {
  const { client, user, error: authError } = await getCachedServerAuth();
  if (!client) return null;
  if (authError) {
    if (isConfirmedInvalidSessionError(authError)) return null;
    logNewsVerificationFailure('editor_session', authError);
    throw new Error('Could not verify the news editor session.', { cause: authError });
  }
  if (!user) return null;

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('role, status, full_name')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) {
    logNewsVerificationFailure('editor_profile', profileError);
    throw new Error('Could not verify the news editor profile.', { cause: profileError });
  }
  if (profile?.role !== 'news_editor' || profile.status !== 'active') return null;

  const { data: settings, error: settingsError } = await client
    .from('news_editor_settings')
    .select('can_publish')
    .eq('editor_id', user.id)
    .maybeSingle();
  if (settingsError) {
    logNewsVerificationFailure('editor_settings', settingsError);
    throw new Error('Could not verify the news editor settings.', { cause: settingsError });
  }

  return {
    client,
    userId: user.id,
    fullName: profile.full_name || 'নিউজ এডিটর',
    canPublish: settings?.can_publish === true,
  };
}

export function createAuthAdminClient(): SupabaseClient | null {
  if (typeof window !== 'undefined') return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createRecoveryMailClient(): SupabaseClient | null {
  if (typeof window !== 'undefined') return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function newsEditorRedirectUrl(nextPath = '/news/editor'): string {
  return new URL(
    `/auth/callback?next=${encodeURIComponent(nextPath)}`,
    getSiteUrl()
  ).toString();
}
