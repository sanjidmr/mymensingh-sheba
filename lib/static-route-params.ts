import { createClient } from '@supabase/supabase-js';

type ParamName = 'id' | 'slug';
type StaticParam = { id: string } | { slug: string };
const STATIC_PARAMS_TIMEOUT_MS = 45_000;
const STATIC_PARAMS_ATTEMPTS = 3;

function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function loadParams(
  name: ParamName,
  load: (
    client: NonNullable<ReturnType<typeof publicClient>>,
    signal: AbortSignal
  ) => PromiseLike<{
    data: Array<Record<string, unknown>> | null;
    error: { message: string } | null;
  }>
): Promise<StaticParam[]> {
  const client = publicClient();
  if (!client) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Supabase public credentials are required to generate static route params.');
    }
    return [];
  }

  for (let attempt = 0; attempt < STATIC_PARAMS_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), STATIC_PARAMS_TIMEOUT_MS);
    try {
      const { data, error } = await load(client, controller.signal);
      if (error) {
        const permanentPermissionFailure =
          error.message?.toLowerCase().includes('permission denied') ||
          error.message?.toLowerCase().includes('row-level security') ||
          (error as { code?: string }).code === '42501';
        if (permanentPermissionFailure) {
          console.warn(
            `Static ${name} params are unavailable due to public database permissions; dynamic routes will render on demand.`,
            { code: (error as { code?: string }).code }
          );
          return [];
        }
        if (!isTransientFetchFailure(error)) {
          throw new Error(`Static ${name} routes could not be loaded: ${error.message}`);
        }
        if (attempt === STATIC_PARAMS_ATTEMPTS - 1) {
          console.warn(
            `Static ${name} params could not be loaded after ${STATIC_PARAMS_ATTEMPTS} attempts; dynamic routes will render on demand.`
          );
          return [];
        }
      } else {
        const values = [...new Set((data ?? [])
          .map((row) => row[name])
          .filter((value): value is string => typeof value === 'string' && value.length > 0))];
        return values.map((value) => name === 'id' ? { id: value } : { slug: value });
      }
    } catch (error) {
      if (!isTransientFetchFailure(error)) throw error;
      if (attempt === STATIC_PARAMS_ATTEMPTS - 1) {
        console.warn(
          `Static ${name} params could not be loaded after ${STATIC_PARAMS_ATTEMPTS} attempts; dynamic routes will render on demand.`
        );
        return [];
      }
    } finally {
      clearTimeout(timeout);
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }

  return [];
}

function isTransientFetchFailure(error: unknown): boolean {
  const name = error && typeof error === 'object' && 'name' in error
    ? String(error.name)
    : '';
  const message = error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
  const status = error && typeof error === 'object' && 'status' in error
    ? Number(error.status)
    : undefined;
  const code = error && typeof error === 'object' && 'code' in error
    ? String(error.code)
    : '';
  const responseCode = /^\d{3}$/.test(code) ? Number(code) : status;
  return error instanceof TypeError ||
    code === '42501' ||
    code === 'PGRST301' ||
    /permission denied|row-level security|insufficient privilege/i.test(message) ||
    (responseCode !== undefined &&
      (responseCode === 408 || responseCode === 429 || responseCode >= 500)) ||
    name === 'AbortError' ||
    /aborterror|operation was aborted|signal is aborted/i.test(message) ||
    /fetch(?: failed| error)|network|timeout|timed out|enotfound|econn|internal server error|bad gateway|service unavailable|gateway timeout|temporarily unavailable/i.test(message);
}

export function getPublicToletStaticParams(): Promise<StaticParam[]> {
  return loadParams('id', (client, signal) => client
    .from('tolet_listings')
    .select('id')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(5000)
    .abortSignal(signal));
}

export function getPublicPostStaticParams(kind: string): Promise<StaticParam[]> {
  return loadParams('slug', (client, signal) => client
    .from('community_posts')
    .select('slug')
    .eq('kind', kind)
    .eq('status', 'approved')
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(5000)
    .abortSignal(signal));
}

export function getPublicServiceStaticParams(category: string): Promise<StaticParam[]> {
  return loadParams('slug', (client, signal) => client
    .from('service_listings')
    .select('slug')
    .eq('category', category)
    .eq('status', 'approved')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(5000)
    .abortSignal(signal));
}
