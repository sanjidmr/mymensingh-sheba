import {
  getAnalyticsRequestContext,
  isSameOriginRequest,
  logAnalyticsFailure,
  visitorCookieHeader,
} from '@/lib/analytics/analytics-server';
import { isAnalyticsEnabled } from '@/lib/analytics/enabled';

export async function POST(request: Request) {
  if (!isAnalyticsEnabled()) return new Response(null, { status: 204 });
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: 'Cross-origin analytics writes are not allowed.' }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: 'Invalid visitor heartbeat.' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return Response.json({ error: 'Invalid visitor heartbeat.' }, { status: 400 });
  }

  const body = payload as Record<string, unknown>;
  if (
    typeof body.visitorId !== 'string'
  ) {
    return Response.json({ error: 'Invalid visitor heartbeat.' }, { status: 400 });
  }

  const context = await getAnalyticsRequestContext(request);

  if ('error' in context) {
    return new Response(null, { status: 202 });
  }
  if (context.trafficClass === 'bot' || context.trafficClass === 'internal') {
    return new Response(null, { status: 204 });
  }

  try {
    const { error } = await context.client.rpc('fn_record_active_visitor_v2', {
      p_visitor_id: context.visitorId,
      p_traffic_class: context.trafficClass,
    });

    if (error) {
      logAnalyticsFailure('active_visitor_rpc', error);
      return new Response(null, { status: 202 });
    }
  } catch (error) {
    logAnalyticsFailure('active_visitor_rpc_exception', error);
    return new Response(null, { status: 202 });
  }

  const headers = new Headers();
  if (context.setVisitorCookie) {
    headers.set('Set-Cookie', visitorCookieHeader(request, context.visitorId));
  }
  return new Response(null, { status: 204, headers });
}
