'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, MapPin, Phone, UserRound } from 'lucide-react';
import Navbar from '@/components/Navbar';
import SplashScreen from '@/components/site/SplashScreen';
import { useAuth } from '@/lib/auth-context';
import { normalizeAreaName } from '@/lib/area-names';
import { isOnboardingComplete, normalizeBangladeshPhone } from '@/lib/onboarding';
import type { UserProfile } from '@/lib/supabase/types';
import { completeOnboarding } from './actions';
import AuthVerificationRetry from '@/components/auth/AuthVerificationRetry';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isLoading, authRestoreError } = useAuth();

  useEffect(() => {
    if (isLoading || authRestoreError) return;
    if (!user) {
      router.replace('/login?next=%2Fonboarding');
      return;
    }
    if (user.role === 'admin') {
      router.replace('/admin');
      return;
    }
    if (user.role === 'news_editor') {
      router.replace('/news/editor');
      return;
    }
    if (isOnboardingComplete(user)) {
      router.replace('/welcome');
    }
  }, [authRestoreError, isLoading, router, user]);

  if (authRestoreError) {
    return <AuthVerificationRetry />;
  }

  if (isLoading || !user || user.role === 'admin' || user.role === 'news_editor' || isOnboardingComplete(user)) {
    return <SplashScreen />;
  }

  return <OnboardingForm key={user.id} user={user} />;
}

function OnboardingForm({ user }: { user: UserProfile }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState(user.phone || '');
  const [primaryAreaId, setPrimaryAreaId] = useState(
    user.primaryAreaId === 'charpara' && !user.onboardingCompletedAt
      ? ''
      : user.primaryAreaId || ''
  );
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const phoneWasProvided = Boolean(normalizeBangladeshPhone(user.phone || ''));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');

    if (fullName.trim().length < 2) {
      setFieldError('আপনার নাম কমপক্ষে ২ অক্ষরের লিখুন।');
      return;
    }
    if (!normalizeBangladeshPhone(phone)) {
      setFieldError('সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।');
      return;
    }
    const areaName = normalizeAreaName(primaryAreaId);
    if (!areaName || areaName.length > 100) {
      setFieldError('আপনার এলাকার নাম লিখুন (সর্বোচ্চ ১০০ অক্ষর)।');
      return;
    }
    setFieldError('');
    setSaving(true);
    try {
      const result = await completeOnboarding({ fullName, phone, primaryAreaId: areaName });
      if (!result.success) {
        setFormError(result.error || 'তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      window.location.replace('/welcome');
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f8f5]">
      <Navbar />
      <main data-onboarding-shell className="flex flex-1 items-start px-3 py-3 sm:items-center sm:px-6 sm:py-8">
        <div className="mx-auto grid w-full max-w-5xl min-w-0 gap-3 sm:gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-10">
          <section className="min-w-0 rounded-2xl bg-brand-800 px-4 py-4 text-white shadow-[0_8px_24px_rgba(12,59,46,0.12)] sm:max-w-md sm:rounded-none sm:bg-transparent sm:px-0 sm:py-0 sm:text-ink-900 sm:shadow-none">
            <p className="inline-flex rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white sm:border-0 sm:bg-brand-50 sm:text-[11px] sm:text-brand-700">
              আপনার অ্যাকাউন্ট সেটআপ
            </p>
            <h1 className="mt-2 text-[21px] font-extrabold leading-tight tracking-tight text-white sm:mt-3 sm:text-4xl sm:text-ink-900">
              আপনার এলাকার সেবাগুলো পেতে
              <span className="mt-0.5 block text-emerald-100 sm:mt-1 sm:text-brand-700">আর মাত্র এক ধাপ</span>
            </h1>
            <p className="mt-2 max-w-sm text-[12px] leading-5 text-white/80 sm:mt-4 sm:text-base sm:leading-7 sm:text-ink-600">
              সঠিক সেবা ও স্থানীয় সহায়তা পৌঁছে দিতে আপনার কয়েকটি তথ্য দরকার।
              এগুলো আপনার প্রোফাইলে নিরাপদে সংরক্ষিত থাকবে।
            </p>
            <div className="mt-3 h-0.5 w-10 bg-white/60 sm:mt-6 sm:h-1 sm:w-16 sm:bg-red-600" aria-hidden="true" />
          </section>

          <section className="min-w-0 rounded-2xl border border-[#e1e9e2] bg-white p-4 shadow-[0_8px_30px_rgba(20,54,39,0.07)] sm:rounded-3xl sm:p-7 lg:p-8">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold tracking-[0.12em] text-brand-700 sm:text-[11px]">
                  ধাপ ১ · প্রোফাইল
                </p>
                <h2 className="mt-1 text-[17px] font-extrabold leading-tight text-ink-900 sm:text-xl">
                  প্রয়োজনীয় তথ্য
                </h2>
              </div>
              <span className="inline-flex shrink-0 items-center rounded-full bg-brand-50 px-2.5 py-1.5 text-[10px] font-bold text-brand-800 sm:px-3 sm:text-[11px]">
                ৩টি তথ্য
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-500 sm:text-sm">
              তারকা (*) চিহ্নিত ঘরগুলো পূরণ করুন।
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 sm:mt-6 sm:space-y-5" noValidate>
              <div className="min-w-0">
                <label htmlFor="onboarding-name" className="mb-1.5 block text-[13px] font-bold text-ink-800 sm:mb-2 sm:text-sm">
                  আপনার নাম <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-700/70" aria-hidden="true" />
                  <input
                    id="onboarding-name"
                    autoComplete="off"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    maxLength={100}
                    placeholder="আপনার পূর্ণ নাম লিখুন"
                    className="min-h-12 w-full min-w-0 rounded-xl border border-mist-200 bg-white py-3 pl-11 pr-3 text-base text-ink-900 shadow-sm outline-none transition-colors placeholder:text-ink-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label htmlFor="onboarding-phone" className="mb-1.5 block text-[13px] font-bold text-ink-800 sm:mb-2 sm:text-sm">
                  মোবাইল নম্বর <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-700/70" aria-hidden="true" />
                  <input
                    id="onboarding-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="01XXXXXXXXX"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    readOnly={phoneWasProvided}
                    maxLength={16}
                    className="min-h-12 w-full min-w-0 rounded-xl border border-mist-200 bg-white py-3 pl-11 pr-3 text-base text-ink-900 shadow-sm outline-none transition-colors placeholder:text-ink-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100 read-only:bg-mist-50 read-only:text-ink-600"
                  />
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-500">বাংলাদেশি ১১-সংখ্যার মোবাইল নম্বর দিন।</p>
              </div>

              <div className="min-w-0">
                <label htmlFor="onboarding-area" className="mb-1.5 block text-[13px] font-bold text-ink-800 sm:mb-2 sm:text-sm">
                  আপনার এলাকা <span className="text-red-600">*</span>
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-700/70" aria-hidden="true" />
                  <input
                    id="onboarding-area"
                    type="text"
                    value={primaryAreaId}
                    onChange={(event) => setPrimaryAreaId(event.target.value)}
                    maxLength={100}
                    autoComplete="address-level3"
                    placeholder="আপনার এলাকার নাম লিখুন"
                    className="min-h-12 w-full min-w-0 appearance-none rounded-xl border border-mist-200 bg-white py-3 pl-11 pr-3 text-base text-ink-900 shadow-sm outline-none transition-colors placeholder:text-ink-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100"
                  />
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-500">নিজের এলাকার নাম লিখুন; তালিকা থেকে বেছে নেওয়া বাধ্যতামূলক নয়।</p>
              </div>

              {(fieldError || formError) && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] leading-relaxed text-red-800 sm:text-sm"
                >
                  {fieldError || formError}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                aria-busy={saving}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-extrabold text-white shadow-[0_5px_14px_rgba(12,59,46,0.18)] transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                    তথ্য সংরক্ষণ হচ্ছে…
                  </>
                ) : (
                  <>তথ্য সংরক্ষণ করুন <ArrowRight className="h-4 w-4" aria-hidden="true" /></>
                )}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
