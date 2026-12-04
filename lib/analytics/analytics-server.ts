import 'server-only';

import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSiteOrigin } from '@/lib/site-url';
import { fetchWithTimeout } from '@/lib/fetch-with-timeout';
import { isConfirmedInvalidSessionError } from '@/lib/admin/auth-guard-errors';
import { getCachedServerAuth } from '@/lib/supabase/server';
import {
  classifyAnalyticsTraffic,
  type AnalyticsTrafficClass,
} from './traffic-classification';

export type AnalyticsRequestContext =
  | {
      client: SupabaseClient;
      userId: string | null;
      trafficClass: AnalyticsTrafficClass;
      visitorId: string;
      setVisitorCookie: boolean;
    }
    | { error: string; status: number };

const OPAQUE_ID_PATTERN = /^[A-Za-z0-9_-]{6,80}$/;
const loggedFailureAt = new Map<string, number>();

export function logAnalyticsFailure(stage: string, error: unknown): void {
  const now = Date.now();
  const previous = loggedFailureAt.get(stage) ?? 0;
  if (previous > now - 60_000) return;
  loggedFailureAt.set(stage, now);
  for (const [key, loggedAt] of loggedFailureAt) {
    if (loggedAt <= now - 60_000) loggedFailureAt.delete(key);
  }
  const candidate =
    error && typeof error === 'object'
      ? (error as { code?: unknown; status?: unknown; name?: unknown })
      : null;
  console.error(JSON.stringify({
    event: 'analytics.persistence_failed',
    stage,
    code: typeof candidate?.code === 'string' ? candidate.code : undefined,
    status: typeof candidate?.status === 'number' ? candidate.status : undefined,
    errorName: typeof candidate?.name === 'string' ? candidate.name : undefined,
  }));
}

function readVisitorCookie(request: Request): string | null {
    const cookies = request.headers.get('cookie') ?? '';
    const match = /(?:^|;\s*)mms_vid=([^;]+)/.exec(cookies);
    if (!match) return null;
    try {
      const visitorId = decodeURIComponent(match[1]);
      return OPAQUE_ID_PATTERN.test(visitorId) ? visitorId : null;
    } catch {
      return null;
    }
}

export async function getAnalyticsRequestContext(
  request: Request
): Promise<AnalyticsRequestContext> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    if (!url || !serviceRoleKey) {
      logAnalyticsFailure(
        'request_context_configuration',
        new Error('Supabase analytics storage is not configured.')
      );
      return { error: 'Analytics storage is not configured.', status: 503 };
    }

    const cookieHeader = request.headers.get('cookie') ?? '';
    const hasSessionCookie =
      /(?:^|;\s*)sb-[^=;\s]+-auth-token(?:\.\d+)?=[^;]+/.test(cookieHeader);
    const hasBearerToken = /^Bearer\s+\S+$/i.test(request.headers.get('authorization') ?? '');
    const visitorCookie = readVisitorCookie(request);
    let userId: string | null = null;
    let role: string | null = null;
    if (hasSessionCookie || hasBearerToken) {
      const auth = await getCachedServerAuth();
      if (auth.error && !isConfirmedInvalidSessionError(auth.error)) {
        logAnalyticsFailure('request_context_auth', auth.error);
        return { error: 'Could not verify analytics visitor identity.', status: 503 };
      }
      if (!auth.error && auth.user) {
        userId = auth.user.id;
        if (!auth.client) {
          logAnalyticsFailure('request_context_profile', new Error('Authenticated Supabase client is unavailable.'));
          return { error: 'Could not verify analytics visitor role.', status: 503 };
        }
        const { data: profile, error: profileError } = await auth.client
          .from('profiles')
          .select('role, status')
          .eq('id', auth.user.id)
          .maybeSingle();
        if (profileError || !profile) {
          logAnalyticsFailure('request_context_profile', profileError ?? new Error('Profile not found.'));
          return { error: 'Could not verify analytics visitor role.', status: 503 };
        }
        role = profile.status && profile.status !== 'active' ? 'inactive' : profile.role;
      }
    }

    const visitorId = visitorCookie ?? randomUUID();
    const trafficClass = classifyAnalyticsTraffic({
      role,
      userId,
      userAgent: request.headers.get('user-agent') ?? '',
      stableVisitorId: true,
    });

    const client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: fetchWithTimeout },
    });
    return {
      client,
      userId,
      trafficClass,
      visitorId,
      setVisitorCookie: !visitorCookie && trafficClass !== 'bot' && trafficClass !== 'internal',
    };
  } catch (error) {
    logAnalyticsFailure('request_context_exception', error);
    return { error: 'Analytics storage is temporarily unavailable.', status: 503 };
  }
}

export function visitorCookieHeader(request: Request, visitorId: string): string {
  const secure = new URL(getSiteOrigin(request)).protocol === 'https:' ? '; Secure' : '';
  return `mms_vid=${encodeURIComponent(visitorId)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`;
}

export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');
  if (!originHeader && !refererHeader) return false;

  const source = originHeader ?? refererHeader;
  if (!source) return false;

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(source);
  } catch {
    return false;
  }
  if (sourceUrl.protocol !== 'http:' && sourceUrl.protocol !== 'https:') return false;
  if (originHeader && sourceUrl.origin !== originHeader) return false;

  const allowedOrigins = new Set<string>([getSiteOrigin(request)]);

  for (const configuredOrigin of (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)) {
    let configuredUrl: URL;
    try {
      configuredUrl = new URL(configuredOrigin);
    } catch {
      throw new Error(`Invalid origin in ALLOWED_ORIGINS: ${configuredOrigin}`);
    }
    if (
      (configuredUrl.protocol !== 'http:' && configuredUrl.protocol !== 'https:') ||
      configuredUrl.username ||
      configuredUrl.password ||
      configuredUrl.pathname !== '/' ||
      configuredUrl.search ||
      configuredUrl.hash
    ) {
      throw new Error(`Invalid origin in ALLOWED_ORIGINS: ${configuredOrigin}`);
    }
    allowedOrigins.add(configuredUrl.origin);
  }

  const requestUrl = new URL(request.url);
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);
  if (localHosts.has(requestUrl.hostname)) {
    for (const hostname of localHosts) {
      if (hostname === '[::1]') continue;
      const localAlias = new URL(requestUrl);
      localAlias.hostname = hostname;
      allowedOrigins.add(localAlias.origin);
    }
  }

  return allowedOrigins.has(sourceUrl.origin);
}
