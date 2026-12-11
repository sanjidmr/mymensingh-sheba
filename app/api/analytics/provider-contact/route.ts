import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getAnalyticsRequestContext,
  isSameOriginRequest,
  logAnalyticsFailure,
  visitorCookieHeader,
} from '@/lib/analytics/analytics-server';
import { isAnalyticsEnabled } from '@/lib/analytics/enabled';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPAQUE_ID_PATTERN = /^[A-Za-z0-9_-]{6,80}$/;
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,120}$/;
const SERVICE_CATEGORIES = new Set([
  'coaching',
  'wifi',
  'bus',
  'vehicle',
  'electrician',
  'plumber',
  'ac_repair',
  'fridge_repair',
  'home_moving',
]);

type ContactTarget = {
  type: 'service_listing' | 'home_tutor' | 'blood_donor' | 'community_post';
  id: string;
};

function isContactTargetType(value: unknown): value is ContactTarget['type'] {
  return value === 'service_listing' ||
    value === 'home_tutor' ||
    value === 'blood_donor' ||
    value === 'community_post';
}

async function resolveTarget(client: SupabaseClient, target: ContactTarget) {
  if (target.type === 'service_listing') {
    const { data, error } = await client
      .from('service_listings')
      .select('id, category, slug, tags')
      .eq('id', target.id)
      .eq('is_active', true)
      .eq('status', 'approved')
      .maybeSingle();
    if (error) throw error;
    if (!data || !SERVICE_CATEGORIES.has(data.category)) return null;
    const publicCategory = data.category;
    let path: string;
    if (publicCategory === 'wifi' || publicCategory === 'coaching' || publicCategory === 'bus') {
      path = `/${publicCategory}/${data.slug}`;
    } else if (publicCategory === 'vehicle') {
      const vehicleKind = (data.tags ?? []).find((tag: string) =>
        tag === 'গাড়ি' || tag === 'অটো' || tag === 'CNG'
      );
      const vehicleCategory = vehicleKind === 'গাড়ি' ? 'gari'
        : vehicleKind === 'অটো' ? 'auto'
          : vehicleKind === 'CNG' ? 'cng' : null;
      path = vehicleCategory
        ? `/service-listings/${vehicleCategory}/${data.slug}`
        : `/gari-auto-cng/${data.slug}`;
    } else {
      path = `/service-listings/${publicCategory}/${data.slug}`;
    }
    return { category: publicCategory, contentId: data.id, path, routeKind: 'directory' as const };
  }

  if (target.type === 'home_tutor') {
    const { data, error } = await client
      .from('home_tutor_profiles')
      .select('id')
      .eq('id', target.id)
      .eq('status', 'approved')
      .maybeSingle();
    if (error) throw error;
    return data
      ? { category: 'home-tutor', contentId: data.id, path: `/home-tutor/${data.id}`, routeKind: 'directory' as const }
      : null;
  }

  if (target.type === 'blood_donor') {
    const { data, error } = await client
      .from('blood_donor_profiles')
      .select('id')
      .eq('id', target.id)
      .eq('status', 'approved')
      .eq('is_available', true)
      .maybeSingle();
    if (error) throw error;
    return data
      ? { category: 'blood-donor', contentId: data.id, path: '/blood-donor', routeKind: 'directory' as const }
      : null;
  }

  const { data, error } = await client
    .from('community_posts')
    .select('id, slug, kind, deadline, marketplace_status')
    .eq('slug', target.id)
    .eq('status', 'approved')
    .in('kind', ['job', 'buy_sell'])
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.kind === 'buy_sell' && data.marketplace_status !== 'available') return null;
  const todayInDhaka = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  if (data.kind === 'job' && data.deadline && data.deadline < todayInDhaka) return null;
  return {
    category: data.kind,
    contentId: data.slug,
    path: `/${data.kind === 'job' ? 'jobs' : 'buy-sell'}/${data.slug}`,
    routeKind: 'post' as const,
  };
}

export async function POST(request: Request) {
  if (!isAnalyticsEnabled()) return new Response(null, { status: 204 });
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: 'Cross-origin analytics writes are not allowed.' }, { status: 403 });
  }
  if (Number(request.headers.get('content-length') ?? 0) > 4096) {
    return Response.json({ error: 'Analytics event is too large.' }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: 'Invalid analytics event.' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return Response.json({ error: 'Invalid analytics event.' }, { status: 400 });
  }
  const body = payload as Record<string, unknown>;
  const targetType = body.targetType;
  const targetId = body.targetId;
  if (
    typeof body.eventId !== 'string' || !UUID_PATTERN.test(body.eventId) ||
    (body.ctaType !== 'call' && body.ctaType !== 'whatsapp') ||
    typeof body.sessionId !== 'string' || !OPAQUE_ID_PATTERN.test(body.sessionId) ||
    !isContactTargetType(targetType) ||
    typeof targetId !== 'string' ||
    (targetType === 'community_post'
      ? !SLUG_PATTERN.test(targetId)
      : !UUID_PATTERN.test(targetId))
  ) {
    return Response.json({ error: 'Invalid analytics event fields.' }, { status: 400 });
  }

  const context = await getAnalyticsRequestContext(request);
  if ('error' in context) return new Response(null, { status: context.status });
  if (context.trafficClass !== 'guest' && context.trafficClass !== 'authenticated') {
    return new Response(null, { status: 204 });
  }

  try {
    const target = await resolveTarget(context.client, {
      type: targetType,
      id: targetId,
    });
    if (!target) return new Response(null, { status: 204 });

    const { error } = await context.client
      .from('site_events')
      .upsert({
        event_id: body.eventId,
        event_type: 'cta_click',
        path: target.path,
        route_kind: target.routeKind,
        content_id: target.contentId,
        category: target.category,
        cta_type: body.ctaType,
        contact_target_verified: true,
        device_type: null,
        referrer_host: null,
        visitor_id: context.visitorId,
        session_id: body.sessionId,
        user_id: context.userId,
        traffic_class: context.trafficClass,
      }, { onConflict: 'event_id', ignoreDuplicates: true });

    if (error) {
      logAnalyticsFailure('provider_contact_event_upsert', error);
      return new Response(null, { status: 503 });
    }
  } catch (error) {
    logAnalyticsFailure('provider_contact_event_exception', error);
    return new Response(null, { status: 503 });
  }

  const headers = new Headers();
  if (context.setVisitorCookie) {
    headers.set('Set-Cookie', visitorCookieHeader(request, context.visitorId));
  }
  return new NextResponse(null, { status: 204, headers });
}
