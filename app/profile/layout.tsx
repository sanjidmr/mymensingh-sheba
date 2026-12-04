'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { ADMIN_HOME } from '@/lib/auth-routes';
import SplashScreen from '@/components/site/SplashScreen';
import AuthVerificationRetry from '@/components/auth/AuthVerificationRetry';
// ⚠️ DEV AUTH BYPASS — remove together with lib/dev-auth-bypass.ts.
import { DEV_AUTH_BYPASS } from '@/lib/dev-auth-bypass';
import { isOnboardingComplete } from '@/lib/onboarding';

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, authRestoreError } = useAuth();

  // DEV AUTH BYPASS — never active in a production build. Opens `/profile`
  // itself without a session; every other `/profile/*` route keeps the normal
  // login gate. Remove this constant (and the two branches below) with the module.
  const devOpened = DEV_AUTH_BYPASS && pathname === '/profile';

  useEffect(() => {
    if (devOpened) return;
    if (authRestoreError) return;
    if (!isLoading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (
      !isLoading &&
      user &&
      user.role !== 'admin' &&
      user.role !== 'news_editor' &&
      !isOnboardingComplete(user)
    ) {
      router.replace('/onboarding');
      return;
    }
    // A verified admin or news editor belongs in their own area, never in the
    // customer account flow. This also covers a page refresh on /profile or /dashboard.
    if (!isLoading && user && (user.role === 'admin' || user.role === 'news_editor')) {
      router.replace(user.role === 'admin' ? ADMIN_HOME : '/news/editor');
    }
  }, [authRestoreError, devOpened, isLoading, user, router, pathname]);

  if (devOpened) {
    return <>{children}</>;
  }

  if (authRestoreError) {
    return <AuthVerificationRetry />;
  }

  if (
    isLoading ||
    !user ||
    user.role === 'admin' ||
    user.role === 'news_editor' ||
    !isOnboardingComplete(user)
  ) {
    return <SplashScreen />;
  }

  return <>{children}</>;
}