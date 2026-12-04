import { NextResponse, type NextRequest } from 'next/server';
import { getSiteOrigin } from '@/lib/site-url';

const PUBLIC_API_PATHS = new Set([
  '/api/health',
  '/api/area-options',
  '/api/site-content',
  '/api/vehicle-route',
  '/api/tolet/events',
  '/api/analytics/events',
  '/api/analytics/active-visitors',
  '/api/admin-telegram-alerts',
  '/api/admin-telegram-alerts/worker',
]);

const PRIVATE_PAGE_PATHS = [
  '/admin',
  '/dashboard',
  '/profile',
  '/onboarding',
  '/welcome',
  '/news/editor',
];

function isPrivatePath(pathname: string): boolean {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPath.startsWith('/api/')) {
    return !PUBLIC_API_PATHS.has(normalizedPath) &&
      !['/emergency-call', '/ambulance', '/police'].includes(normalizedPath);
  }
  return PRIVATE_PAGE_PATHS.some(
    (path) => normalizedPath === path || normalizedPath.startsWith(`${path}/`)
  );
}

/**
 * Keep middleware off the Supabase hot path. Protected pages, actions, and API
 * handlers perform their own server-side verification so a slow Auth request
 * cannot block public rendering or turn a temporary outage into a logout.
 */
export function middleware(request: NextRequest) {
  const requestHosts = [
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim(),
    request.headers.get('host')?.split(',')[0]?.trim(),
  ];

  const isWwwHost = requestHosts.some((host) => {
    if (!host) return false;
    try {
      return new URL(`https://${host}`).hostname.toLowerCase() === 'www.mymensinghsheba.com';
    } catch {
      return false;
    }
  });

  if (isWwwHost) {
    const canonicalUrl = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      getSiteOrigin(request)
    );
    return NextResponse.redirect(canonicalUrl, 308);
  }

  const response = NextResponse.next();
  if (isPrivatePath(request.nextUrl.pathname)) {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Everything except Next's own build output and static files. Static
     * assets cannot influence routing, and skipping them keeps this off the
     * hot path for images and fonts.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2)$).*)',
  ],
};
