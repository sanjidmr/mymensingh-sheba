'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { ADMIN_HOME } from '@/lib/auth-routes';
import AccountShell from '@/components/account/AccountShell';
import SplashScreen from '@/components/site/SplashScreen';
import AuthVerificationRetry from '@/components/auth/AuthVerificationRetry';
import { isOnboardingComplete } from '@/lib/onboarding';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isLoading, authRestoreError } = useAuth();

  useEffect(() => {
    if (isLoading || authRestoreError) return;
    if (!user) {
      router.replace(`/login?redirect=${encodeURIComponent('/dashboard')}`);
      return;
    }
    if (
      user.role !== 'admin' &&
      user.role !== 'news_editor' &&
      !isOnboardingComplete(user)
    ) {
      router.replace('/onboarding');
      return;
    }
    // A verified admin or news editor belongs in their own area, never in the
    // customer dashboard.
    if (user.role === 'admin') {
      router.replace(ADMIN_HOME);
    }
    if (user.role === 'news_editor') {
      router.replace('/news/editor');
    }
  }, [authRestoreError, isLoading, user, router]);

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

  return <AccountShell>{children}</AccountShell>;
}
