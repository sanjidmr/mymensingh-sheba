'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Lock, Mail, AlertCircle } from 'lucide-react';
import Navbar from '@/components/Navbar';
import AuthShell, { AuthSwitch } from '@/components/auth/AuthShell';
import AuthField, { AuthSubmit } from '@/components/auth/AuthField';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { LIGHT_FOCUS } from '@/components/about/AboutSectionBits';
import { useAuth } from '@/lib/auth-context';
import { getAuthErrorMessage } from '@/lib/auth-error-messages';
import { isSafeInternalPath, resolveAuthRedirect, roleHome } from '@/lib/auth-routes';
import { isOnboardingComplete } from '@/lib/onboarding';
import SplashScreen from '@/components/site/SplashScreen';
import { isAbortError, isTimeoutError, REQUEST_TIMEOUT_MESSAGE } from '@/lib/fetch-with-timeout';
import { ErrorBoundary } from '@/components/ErrorBoundary';

const AUTH_CALLBACK_ERROR =
  'লগইন যাচাই করা যায়নি। লিংকটি মেয়াদোত্তীর্ণ হতে পারে—আবার চেষ্টা করুন।';
const PROFILE_CALLBACK_ERROR =
  'অ্যাকাউন্ট যাচাই হয়েছে, তবে প্রোফাইল তথ্য এখন লোড করা যাচ্ছে না। সংযোগ ঠিক হলে আবার চেষ্টা করুন।';

function LoginForm() {
  const searchParams = useSearchParams();
  // Accept either `next=` (used by the server admin guard and other guards) or
  // the legacy `redirect=` parameter. Only a safe internal path is ever honoured.
  const rawTarget = searchParams.get('next') ?? searchParams.get('redirect');
  const requestedTarget = isSafeInternalPath(rawTarget) ? rawTarget : null;
  const {
    login,
    signInWithGoogle,
    user,
    isLoading: authLoading,
    authRestoreError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState(() =>
    searchParams.get('error') === 'auth'
      ? AUTH_CALLBACK_ERROR
      : searchParams.get('error') === 'profile'
        ? PROFILE_CALLBACK_ERROR
        : ''
  );
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const submittingRef = useRef(false);
  const displayedError = formError || authRestoreError;

  // An authenticated visitor has no business on this page. The destination is
  // derived from their *verified* role, so an admin goes straight to the admin
  // panel and is never bounced into the customer profile.
  //
  // A full-page replace (instead of `router.replace`) is deliberate: it drops
  // the client Router Cache, so a previously cached "not signed in" redirect
  // for the destination cannot bounce the freshly signed-in user back to this
  // form for a second time.
  useEffect(() => {
    if (authLoading || !user) return;
    if (user.role !== 'admin' && user.role !== 'news_editor' && !isOnboardingComplete(user)) {
      window.location.replace('/onboarding');
      return;
    }
    const destination = resolveAuthRedirect(user.role, requestedTarget);
    window.location.replace(destination === '/login' ? roleHome(user.role) : destination);
  }, [authLoading, user, requestedTarget]);

  // While the session is being restored — or right after a successful sign-in
  // while the browser navigates away — never paint the signed-out form again.
  if (authLoading || user) {
    return <SplashScreen />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFormError('');

    const errors: typeof fieldErrors = {};
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      errors.email = 'আপনার ইমেইল লিখুন';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      errors.email = 'সঠিক ইমেইল ঠিকানা লিখুন';
    }
    if (!password) {
      errors.password = 'অনুগ্রহ করে তথ্যটি পূরণ করুন';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await login(normalizedEmail, password);
      if (res.success) {
        // The `user` effect above owns the redirect (and keeps the splash up
        // until the browser leaves this page).
        return;
      }
      if (!res.error) return;
      setFormError(
        isTimeoutError(res.error) ? REQUEST_TIMEOUT_MESSAGE : res.error
      );
    } catch (error) {
      if (!isAbortError(error)) {
        setFormError(isTimeoutError(error)
          ? REQUEST_TIMEOUT_MESSAGE
          : getAuthErrorMessage(error, 'login'));
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setFormError('');
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle(requestedTarget);
      if (!result.success && result.error && !isAbortError(result.error)) {
        setFormError(isTimeoutError(result.error)
          ? REQUEST_TIMEOUT_MESSAGE
          : getAuthErrorMessage(result.error, 'google'));
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setFormError(isTimeoutError(error)
          ? REQUEST_TIMEOUT_MESSAGE
          : getAuthErrorMessage(error, 'google'));
      }
    } finally {
      setGoogleLoading(false);
      submittingRef.current = false;
    }
  };

  return (
    <AuthShell
      eyebrow="স্বাগতম"
      title="আপনার অ্যাকাউন্টে প্রবেশ করুন"
      subtitle="লগইন করে আপনার সেবা ও অনুরোধ পরিচালনা করুন"
      formLabel="লগইন করুন"
      after={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <AuthSwitch
            question="অ্যাকাউন্ট নেই?"
            actionLabel="রেজিস্ট্রেশন করুন"
            href={requestedTarget ? `/register?next=${encodeURIComponent(requestedTarget)}` : '/register'}
          />
          <a
            href="/forgot-password"
            className={`inline-flex items-center gap-1 rounded text-[13.5px] font-semibold text-brand-700 transition-colors hover:text-brand-800 ${LIGHT_FOCUS}`}
          >
            পাসওয়ার্ড ভুলে গেছেন?
          </a>
        </div>
      }
    >
      <GoogleSignInButton onClick={handleGoogleSignIn} loading={googleLoading || loading} />
      <div className="my-3 flex items-center gap-3 text-[11px] font-semibold text-ink-400">
        <span className="h-px flex-1 bg-brand-100" />
        অথবা
        <span className="h-px flex-1 bg-brand-100" />
      </div>
      {displayedError && (
        <p
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] leading-relaxed text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          {displayedError}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-1">
        <AuthField
          label="ইমেইল"
          type="email"
          value={email}
          onChange={(v) => {
            setEmail(v);
            if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
          }}
          placeholder="আপনার ইমেইল ঠিকানা"
          icon={<Mail className="h-4 w-4" />}
          autoComplete="email"
          inputMode="email"
          required
          error={fieldErrors.email}
        />

        <AuthField
          label="পাসওয়ার্ড"
          value={password}
          onChange={(v) => {
            setPassword(v);
            if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
          }}
          placeholder="আপনার পাসওয়ার্ড"
          icon={<Lock className="h-4 w-4" />}
          autoComplete="current-password"
          isPassword
          required
          error={fieldErrors.password}
        />

        <div className="pt-2">
          <AuthSubmit
            loading={loading || googleLoading || authLoading}
            loadingLabel={googleLoading ? 'Google দিয়ে লগইন হচ্ছে…' : 'লগইন হচ্ছে…'}
            label={displayedError === REQUEST_TIMEOUT_MESSAGE ? 'আবার চেষ্টা করুন' : 'লগইন করুন'}
          />
        </div>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col bg-mist-50">
        <Navbar />
        <Suspense fallback={<SplashScreen />}>
          <LoginForm />
        </Suspense>
      </div>
    </ErrorBoundary>
  );
}
