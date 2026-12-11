/**
 * First-party website analytics — the client write path.
 *
 * WHAT THIS IS
 * ------------
 * One small module that every tracked surface calls, so the event vocabulary
 * and the payload shape live in exactly one place. It writes to
 * `public.site_events` (see supabase/migrations/20261014000000_website_analytics.sql).
 *
 * To-Let listing engagement still has its own table and per-listing semantics.
 * Route page views also include To-Let detail routes; the admin rollup keeps
 * route views separate from the session-deduplicated listing engagement panel.
 *
 * WHAT EACH EVENT MEANS — and does not
 * ------------------------------------
 *   page_view     a route was opened. Not a person, not a session.
 *   session_start the first page_view in one browser session.
 *   cta_click     a button was pressed. A press is NOT the outcome: pressing
 *                 "কল করুন" does not prove a call connected, and pressing
 *                 a contact button does not prove a call connected.
 *   form_submit   the database CONFIRMED the underlying row. Only ever emitted
 *                 after the insert resolves without an error.
 *
 * PRIVACY
 * -------
 *   * `visitor_id` reuses the opaque `mms_vid` id the To-Let tracker already
 *     stores, so a person is never counted twice across the two systems. It is
 *     a random UUID — never an IP, a user agent, or a fingerprint.
 *   * `session_id` is a random UUID held in `sessionStorage`; closing the tab
 *     ends the session.
 *   * `referrer_host` keeps the hostname only, stripping any path or query
 *     string that could carry a search term.
 *   * No name, phone number, message body or free text is ever sent.
 *
 * FAILURE POLICY
 * --------------
 * Writes are fire-and-forget through a same-origin server endpoint. A tracking
 * failure is logged and never blocks the visitor's action.
 */
'use client';

import { getVisitorId, hasPersistentVisitorId } from './tolet-tracking';
import { safeStorage, safeUUID } from './safe';
import { apiFetch } from './api-fetch';
import { isAnalyticsEnabled } from './analytics/enabled';

// Reuse the same visitor key the To-Let tracker writes, so the two systems
// agree on who is a repeat visitor. `getVisitorId()` reads it.
const SESSION_KEY = 'mms_sid';
const SESSION_STARTED_KEY = 'mms_session_started';

export type SiteEventType = 'page_view' | 'session_start' | 'cta_click' | 'form_submit';

/** Presses of a button. A press is not a completed action. */
export type CtaClickType =
  | 'call'
  | 'whatsapp'
  | 'contact_request'
  | 'tutor_contact'
  | 'apply'
  | 'other';

/** Confirmed writes. Only emitted after the database accepted the row. */
export type FormSubmitType =
  | 'buy_sell_request'
  | 'contact_message';

export type RouteKind =
  | 'home'
  | 'service'
  | 'tolet'
  | 'post'
  | 'directory'
  | 'auth'
  | 'other';

export type TrackedContactTarget =
  | 'service_listing'
  | 'home_tutor'
  | 'blood_donor'
  | 'community_post';

// ---------------------------------------------------------------------------
// Paths we never track
// ---------------------------------------------------------------------------

/**
 * Admin screens and internal tooling are not website traffic, and auth screens
 * carry a `?next=` path that would write a user's intended destination into the
 * log. Both are excluded.
 */
function isExcludedPath(path: string): boolean {
  return (
    path.startsWith('/admin') ||
    path.startsWith('/api') ||
    path.startsWith('/design-system') ||
    path === '/login' ||
    path === '/register' ||
    path === '/forgot-password' ||
    path === '/reset-password'
  );
}

export function shouldTrackPath(path: string): boolean {
  return Boolean(path) && path.startsWith('/') && !isExcludedPath(path);
}

// ---------------------------------------------------------------------------
// Route classification
// ---------------------------------------------------------------------------

const SERVICE_SLUGS = new Set([
  'electrician',
  'plumber',
  'basha-paltano',
  'ac-fridge',
]);

const DIRECTORY_ROOTS = new Set([
  'tolet',
  'jobs',
  'buy-sell',
  'ambulance',
  'police',
  'emergency-call',
  'blood-donor',
  'coaching',
  'wifi',
  'gari-auto-cng',
  'services',
  'home-moving',
  'about',
  'contact',
  'help',
  'safety',
  'mymensingh',
]);

/**
 * Turns a pathname into the three values the admin rollup groups by. Anything
 * unrecognised becomes `other` rather than guessing, so a page never lands in
 * the wrong ranking.
 */
export function classifyPath(path: string): {
  routeKind: RouteKind;
  contentId: string | null;
  category: string | null;
} {
  if (path === '/') return { routeKind: 'home', contentId: null, category: null };

  const segments = path.split('/').filter(Boolean);
  const first = segments[0] ?? '';

  if ((first === 'jobs' || first === 'buy-sell') && segments[1] === 'create') {
    return { routeKind: 'other', contentId: null, category: null };
  }
  if (first === 'tolet' && segments[1]) {
    return { routeKind: 'tolet', contentId: segments[1], category: 'tolet' };
  }
  if ((first === 'jobs' || first === 'buy-sell') && segments[1]) {
    const category = first === 'buy-sell' ? 'buy_sell' : 'job';
    return { routeKind: 'post', contentId: segments[1], category };
  }
  if (['wifi', 'coaching', 'blood-donor'].includes(first)) {
    return {
      routeKind: 'directory',
      contentId: segments[1] ?? null,
      category: first,
    };
  }
  if (SERVICE_SLUGS.has(first)) {
    if (segments.length === 1) return { routeKind: 'service', contentId: first, category: first };
    return { routeKind: 'directory', contentId: segments[1] ?? first, category: first };
  }
  if (DIRECTORY_ROOTS.has(first)) {
    return { routeKind: 'directory', contentId: segments[1] ?? first, category: null };
  }
  if (first === 'profile' || first === 'dashboard') {
    return { routeKind: 'other', contentId: null, category: null };
  }
  return { routeKind: 'other', contentId: null, category: null };
}

// ---------------------------------------------------------------------------
// Identity and environment (all best-effort, all optional)
// ---------------------------------------------------------------------------

let memorySessionId: string | null = null;

function randomId(): string {
  return safeUUID();
}

function getSessionId(): string {
  try {
    const existing = safeStorage.get(SESSION_KEY, 'session');
    if (existing) return existing;
    const created = randomId();
    safeStorage.set(SESSION_KEY, created, 'session');
    return created;
  } catch {
    if (!memorySessionId) memorySessionId = randomId();
    return memorySessionId;
  }
}

function deviceType(): 'mobile' | 'tablet' | 'desktop' {
  const width = window.innerWidth;
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

/** Hostname only — never the full URL, which can carry a search term. */
function referrerHost(): string | null {
  try {
    const raw = document.referrer;
    if (!raw) return null;
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, '');
    if (!host || host === window.location.hostname) return null;
    return host.slice(0, 200);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Write path
// ---------------------------------------------------------------------------

interface EventPayload {
  eventType: SiteEventType;
  path: string;
  routeKind?: RouteKind;
  contentId?: string | null;
  category?: string | null;
  ctaType?: CtaClickType | FormSubmitType | null;
}

const CLIENT_LOG_INTERVAL_MS = 60_000;
const lastClientLogAt = new Map<string, number>();

function logAnalyticsFailure(path: string, reason: string): void {
  const now = Date.now();
  if ((lastClientLogAt.get(path) ?? 0) > now - CLIENT_LOG_INTERVAL_MS) return;
  lastClientLogAt.set(path, now);
  console.warn('Analytics request failed.', { path, reason });
}

async function postAnalytics(
  path: string,
  body: Record<string, unknown>,
  timeoutMs = 3_500
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await apiFetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      priority: 'low',
      signal: controller.signal,
      body: JSON.stringify(body),
    });
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function writeEvent(payload: EventPayload): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!isAnalyticsEnabled()) return;
  if (!shouldTrackPath(payload.path)) return;

  try {
    const classified = classifyPath(payload.path);
    const response = await postAnalytics('/api/analytics/events', {
      eventId: randomEventId(),
      eventType: payload.eventType,
      path: payload.path,
      routeKind: payload.routeKind ?? classified.routeKind,
      contentId: payload.contentId ?? classified.contentId,
      category: payload.category ?? classified.category,
      ctaType: payload.ctaType ?? null,
      deviceType: deviceType(),
      referrerHost: referrerHost(),
      visitorId: getVisitorId(),
      identityPersistent: hasPersistentVisitorId(),
      sessionId: getSessionId(),
    });
    if (!response.ok) {
      logAnalyticsFailure('/api/analytics/events', `HTTP ${response.status}`);
    }
  } catch (error) {
    logAnalyticsFailure(
      '/api/analytics/events',
      error instanceof Error ? error.message : String(error)
    );
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

let lastActiveVisitorAt = 0;
let consecutiveHeartbeatFailures = 0;
let heartbeatCircuitOpenUntil = 0;
const profileViewsInMemory = new Set<string>();

function randomEventId(): string {
  return safeUUID();
}

/**
 * Records a page view, and — once per session — a session_start carrying the
 * landing path. Called for the initial load and for every client-side
 * navigation.
 */
export function trackPageView(path: string): void {
  if (typeof window === 'undefined') return;
  if (!shouldTrackPath(path)) return;
  let firstInSession = false;
  try {
    firstInSession = !safeStorage.get(SESSION_STARTED_KEY, 'session');
    if (firstInSession) safeStorage.set(SESSION_STARTED_KEY, '1', 'session');
  } catch {
    firstInSession = true;
  }

  if (firstInSession) {
    void writeEvent({ eventType: 'session_start', path });
  }
  void writeEvent({ eventType: 'page_view', path });
}

/** Records one visible donor-card impression per profile and browser session. */
export function trackProfileView(profileId: string, category: 'blood-donor'): void {
  if (typeof window === 'undefined' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profileId)) return;
  const key = `${category}:${profileId}`;
  if (profileViewsInMemory.has(key)) return;
  try {
    const storageKey = `mms_profile_view:${key}`;
    if (safeStorage.get(storageKey, 'session')) {
      profileViewsInMemory.add(key);
      return;
    }
    safeStorage.set(storageKey, '1', 'session');
  } catch {
    // The in-memory guard still limits this tab to one impression per profile.
  }
  profileViewsInMemory.add(key);
  void writeEvent({
    eventType: 'page_view',
    path: `/${category}/${profileId}`,
    routeKind: 'directory',
    contentId: profileId,
    category,
  });
}

/** Records a lightweight heartbeat for the opaque browser visitor id. */
export function trackActiveVisitor(path: string): void {
  if (
    typeof window === 'undefined' ||
    !isAnalyticsEnabled() ||
    document.visibilityState !== 'visible' ||
    !shouldTrackPath(path)
  ) return;
  const now = Date.now();
  if (now < heartbeatCircuitOpenUntil || now - lastActiveVisitorAt < 45_000) return;
  lastActiveVisitorAt = now;

  void postAnalytics('/api/analytics/active-visitors', {
    visitorId: getVisitorId(),
    identityPersistent: hasPersistentVisitorId(),
  }, 3_000).then((response) => {
    if (response.status === 202 || !response.ok) {
      consecutiveHeartbeatFailures += 1;
      logAnalyticsFailure('/api/analytics/active-visitors', `HTTP ${response.status}`);
      if (consecutiveHeartbeatFailures >= 3) {
        heartbeatCircuitOpenUntil = Date.now() + 5 * 60_000;
        consecutiveHeartbeatFailures = 0;
      }
      return;
    }
    consecutiveHeartbeatFailures = 0;
  }).catch((error: unknown) => {
    consecutiveHeartbeatFailures += 1;
    logAnalyticsFailure(
      '/api/analytics/active-visitors',
      error instanceof Error ? error.message : String(error)
    );
    if (consecutiveHeartbeatFailures >= 3) {
      heartbeatCircuitOpenUntil = Date.now() + 5 * 60_000;
      consecutiveHeartbeatFailures = 0;
    }
  });
}

/** A button was pressed. Not proof the action completed. */
export function trackCtaClick(input: {
  ctaType: Exclude<CtaClickType, 'call' | 'whatsapp'>;
  path?: string;
  contentId?: string | null;
  category?: string | null;
  routeKind?: RouteKind;
}): void {
  if (typeof window === 'undefined') return;
  const path = input.path ?? window.location.pathname;
  void writeEvent({
    eventType: 'cta_click',
    path,
    routeKind: input.routeKind,
    contentId: input.contentId ?? null,
    category: input.category ?? null,
    ctaType: input.ctaType,
  });
}

/** Records a contact click after a server-verified public listing/profile lookup. */
export function trackProviderContact(
  targetType: TrackedContactTarget,
  targetId: string,
  ctaType: 'call' | 'whatsapp'
): void {
  if (typeof window === 'undefined' || !isAnalyticsEnabled()) return;
  const dedupeKey = `${targetType}:${targetId}:${ctaType}`;
  const now = Date.now();
  const recentAt = recentProviderContactEvents.get(dedupeKey);
  if (recentAt !== undefined && now - recentAt < 1000) return;
  recentProviderContactEvents.set(dedupeKey, now);
  for (const [key, timestamp] of recentProviderContactEvents) {
    if (now - timestamp >= 1000) recentProviderContactEvents.delete(key);
  }
  void postAnalytics('/api/analytics/provider-contact', {
    eventId: randomEventId(),
    targetType,
    targetId,
    ctaType,
    sessionId: getSessionId(),
  }).then((response) => {
    if (!response.ok) {
      logAnalyticsFailure('/api/analytics/provider-contact', `HTTP ${response.status}`);
    }
  }).catch((error: unknown) => {
    logAnalyticsFailure(
      '/api/analytics/provider-contact',
      error instanceof Error ? error.message : String(error)
    );
  });
}

const recentProviderContactEvents = new Map<string, number>();

/**
 * The database confirmed a form's row. Call this ONLY on the success branch of
 * a real await — never on submit, and never on an optimistic success screen.
 */
export function trackFormSubmit(input: {
  ctaType: FormSubmitType;
  path?: string;
  contentId?: string | null;
  category?: string | null;
  routeKind?: RouteKind;
}): void {
  if (typeof window === 'undefined') return;
  const path = input.path ?? window.location.pathname;
  void writeEvent({
    eventType: 'form_submit',
    path,
    routeKind: input.routeKind,
    contentId: input.contentId ?? null,
    category: input.category ?? null,
    ctaType: input.ctaType,
  });
}
