'use client';

import type { Metadata } from 'next';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Facebook } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ContactHero from '@/components/contact/ContactHero';
import ContactComposer from '@/components/contact/ContactComposer';
import ContactPostCta from '@/components/contact/ContactPostCta';
import ContactFaq from '@/components/contact/ContactFaq';
import ContactLocation from '@/components/contact/ContactLocation';
import ContactClosing from '@/components/contact/ContactClosing';
import { mergeSiteContact } from '@/lib/site-content';
import type { SiteContentOverrides } from '@/lib/site-content';
import { fetchSiteContentOverrides } from '@/lib/site-content-client';
import type { ContactSubject } from '@/lib/contact-types';

export const metadata: Metadata = {
  title: 'যোগাযোগ করুন — Mymensingh Sheba',
  description:
    'Mymensingh Sheba-এর সাথে যোগাযোগ করুন — প্রশ্ন, পরামর্শ, সমস্যা বা সহযোগিতার জন্য। অনলাইনে বার্তা পাঠান, অথবা নিজের সেবা ময়মনসিংহের মানুষের কাছে পৌঁছে দিন।',
};

export default function ContactPageClient() {
  const searchParams = useSearchParams();
  const [overrides, setOverrides] = useState<SiteContentOverrides>();
  const requestedSubject = searchParams.get('subject');
  const initialSubject: ContactSubject | '' = requestedSubject === 'news_submission' ? 'news_submission' : '';

  useEffect(() => {
    let active = true;
    fetchSiteContentOverrides().then((payload) => {
      if (active && payload) setOverrides(payload);
    });
    return () => {
      active = false;
    };
  }, []);

  const contact = mergeSiteContact(overrides);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-mist-50">
      <Navbar />
      <main className="flex-1">
        <nav
          aria-label="ব্রেডক্রাম্ব"
          className="mx-auto flex w-full max-w-7xl items-center gap-1.5 px-4 pt-4 text-xs text-ink-500 sm:px-6 sm:pt-6 sm:text-sm lg:px-8"
        >
          <Link href="/" className="transition-colors hover:text-brand-800">
            হোম
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-brand-300" aria-hidden="true" />
          <span aria-current="page" className="font-medium text-ink-700">
            যোগাযোগ
          </span>
        </nav>
        <ContactHero contact={contact} />
        <Suspense fallback={null}>
          <ContactComposer key={initialSubject} contact={contact} initialSubject={initialSubject} />
        </Suspense>
        <ContactPostCta />
        <ContactFaq />
        <ContactLocation contact={contact} />
        <section className="mx-auto w-full max-w-4xl px-4 pb-8 sm:px-6 sm:pb-10 lg:px-8">
          <div className="rounded-xl border border-brand-100 bg-white px-4 py-5 text-center shadow-sm sm:px-6">
            <h2 className="text-lg font-extrabold leading-snug text-ink-900 sm:text-xl">
              আমাদের সকল আপডেট পেতে ফেসবুক পেজে যুক্ত হন
            </h2>
            <a
              href="https://www.facebook.com/share/1YTmXUL8FU/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#1877F2] px-5 text-sm font-extrabold text-white transition-colors hover:bg-[#1468d5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              <Facebook className="h-5 w-5" aria-hidden="true" />
              ফেসবুক পেজ খুলুন
            </a>
          </div>
        </section>
        <ContactClosing />
      </main>
      <Footer highlightFacebook />
    </div>
  );
}
