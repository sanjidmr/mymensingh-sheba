import { NextRequest, NextResponse } from 'next/server';
import { createServerSideClient } from '@/lib/supabase/server';
import { isSafeInternalPath, resolveAuthRedirect } from '@/lib/auth-routes';
import { isOnboardingComplete } from '@/lib/onboarding';
import { getSiteOrigin } from '@/lib/site-url';

function authFailure(request: NextRequest, error = 'auth'): NextResponse {
  const loginUrl = new URL('/login', getSiteOrigin(request));
  loginUrl.searchParams.set('error', error);
  return NextResponse.redirect(loginUrl);
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const requested = isSafeInternalPath(requestUrl.searchParams.get('next'))
    ? requestUrl.searchParams.get('next')
    : null;

  if (!code) return authFailure(request);

  const supabase = await createServerSideClient();
  if (!supabase) return authFailure(request);

  let exchangeResult;
  try {
    exchangeResult = await supabase.auth.exchangeCodeForSession(code);
  } catch (error) {
    console.error('Auth callback code exchange failed:', error);
    return authFailure(request);
  }
  if (exchangeResult.error || !exchangeResult.data.user) {
    console.error('Auth callback code exchange failed:', exchangeResult.error);
    return authFailure(request);
  }

  const user = exchangeResult.data.user;
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, status, full_name, phone, primary_area_id, onboarding_completed_at')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('Auth callback profile lookup failed:', profileError ?? 'Profile row not found');
    return authFailure(request, 'profile');
  }
  if (!profile) {
    console.error('Auth callback profile lookup failed: Profile row not found');
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) console.error('Auth callback session cleanup failed:', signOutError);
    return authFailure(request, 'profile');
  }
  if ((profile.status ?? 'active') !== 'active') {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) console.error('Auth callback session cleanup failed:', signOutError);
    return authFailure(request);
  }

  const role =
    profile.role === 'admin'
      ? 'admin'
      : profile.role === 'news_editor'
        ? 'news_editor'
        : 'customer';
  const needsOnboarding =
    role === 'customer' &&
    !isOnboardingComplete({
      fullName: profile.full_name,
      phone: profile.phone,
      primaryAreaId: profile.primary_area_id,
      onboardingCompletedAt: profile.onboarding_completed_at,
    });
  const destination =
    requested === '/reset-password'
      ? '/reset-password'
      : needsOnboarding
        ? '/onboarding'
        : resolveAuthRedirect(role, requested);

  return NextResponse.redirect(new URL(destination, getSiteOrigin(request)));
}
