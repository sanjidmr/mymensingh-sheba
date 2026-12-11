'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { MapPin, Phone, Mail, ShieldCheck, Facebook, MessageCircle } from 'lucide-react';
import { LAUNCH_SERVICES } from '@/lib/services-data';
import { CONTACT_FORM_ANCHOR, FACEBOOK_PAGE_URL, SITE_CONTACT } from '@/lib/site-contact';
import {
  DEFAULT_FOOTER_CONTENT,
  mergeSiteContact,
  mergeLaunchServices,
  type SiteContentOverrides,
} from '@/lib/site-content';
import { useAuth } from '@/lib/auth-context';
import { fetchSiteContentOverrides } from '@/lib/site-content-client';
import { PUBLIC_PHONE, PUBLIC_WHATSAPP_URL } from '@/lib/site-contact';

/**
 * The public footer.
 *
 * The admin's footer and service-catalog overrides are read from the existing
 * public site-content endpoint. The hotline is fixed in the site contact config.
 */
export default function Footer({ highlightFacebook = false }: { highlightFacebook?: boolean } = {}) {
  const pathname = usePathname();
  const { user, isLoading } = useAuth();
  const currentYear = 2026;
  const [overrides, setOverrides] = useState<SiteContentOverrides>();
  const isPostingForm =
    pathname === '/dashboard/new' ||
    /^\/dashboard\/(coaching|wifi)\/new\/?$/.test(pathname) ||
    /^\/dashboard\/(coaching|wifi)\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/profile\/tolet\/(new|setup)\/?$/.test(pathname) ||
    /^\/profile\/tolet\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/profile\/(home-tutor|blood-donor)\/(setup|edit)\/?$/.test(pathname) ||
    /^\/profile\/posts\/[^/]+\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/(buy-sell|jobs)\/create\/?$/.test(pathname);

  useEffect(() => {
    if (isPostingForm) return;
    let active = true;
    fetchSiteContentOverrides()
      .then((payload) => {
        if (active && payload) setOverrides(payload);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [isPostingForm]);

  const contact = mergeSiteContact(overrides);
  const services = mergeLaunchServices(LAUNCH_SERVICES, overrides?.launch_services);

  const serviceLinks = services.filter(
    (s) =>
      [
        'tolet',
        'electrician',
        'plumber',
        'home-moving',
        'home-tutor',
        'blood-donor',
        'police',
        'ambulance',
      ].includes(s.slug)
  );
  const serviceHref: Record<string, string> = {
    'home-tutor': '/home-tutor',
    police: '/police',
    ambulance: '/ambulance',
  };

  const footerContent = overrides?.footer_content ?? DEFAULT_FOOTER_CONTENT;
  const companyLinks = footerContent.companyLinks.filter(
    (link) => link.href !== '/how-it-works' && link.href !== '/#how-it-works',
  );

  if (isPostingForm) return null;

  return (
    <footer className="border-t border-brand-900 bg-brand-950 text-brand-100/80">
      <div className="mx-auto w-full max-w-7xl px-4 py-5 max-sm:py-3 sm:px-6 sm:py-7 lg:px-8">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 max-sm:gap-y-3 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-6 lg:grid-cols-12 lg:gap-x-7">
          {/* Brand */}
          <div className="col-span-2 sm:col-span-2 lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-3">
              <div className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-white/10">
                <Image
                  src="/logo.webp"
                  alt="Mymensingh Sheba লোগো"
                  width={230}
                  height={230}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-extrabold tracking-tight text-white">
                  Mymensingh Sheba
                </span>
                <span className="text-xs font-semibold text-brand-300">ময়মনসিংহ সেবা</span>
              </div>
            </Link>

            <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-brand-100/70">
              {footerContent.description}
            </p>

            <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-bronze-400/25 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-brand-100/90">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-bronze-300" />
              ময়মনসিংহ সিটি কর্পোরেশন এলাকার সেবায়
            </div>

            <div className="mt-2 space-y-1 text-[13px]">
              {contact.phone ? (
                <a
                  href={PUBLIC_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 text-brand-100/70 transition-colors hover:text-white"
                >
                  <Phone className="h-4 w-4 text-brand-300" />
                  {PUBLIC_PHONE}
                </a>
              ) : (
                <a href={`/#${CONTACT_FORM_ANCHOR}`} className="flex items-center gap-2.5 text-brand-100/70">
                  <Phone className="h-4 w-4 text-brand-300" />
                  {SITE_CONTACT.phonePendingBn}
                </a>
              )}
              {user && !isLoading && (
                <a href={`mailto:${contact.email}`} className="flex items-center gap-2.5 text-brand-100/70 transition-colors hover:text-white">
                  <Mail className="h-4 w-4 text-brand-300" />
                  {contact.email}
                </a>
              )}
            </div>

            <div className="mt-2 flex items-center gap-2.5">
              {!user || isLoading ? (
                <Link href="/login" className="text-xs font-semibold text-brand-100/70 hover:text-white">
                  চ্যাট বা বার্তার জন্য লগইন করুন
                </Link>
              ) : contact.socials.length > 0 ? (
                contact.socials.map((social) =>
                  social.href ? (
                    <a
                      key={social.labelBn}
                      href={social.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={social.labelBn}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-bronze-400/25 bg-white/[0.04] text-brand-100/80 transition-colors hover:border-bronze-400/60 hover:bg-brand-700 hover:text-white"
                    >
                      {social.icon === 'messenger' ? (
                        <MessageCircle className="h-4 w-4" />
                      ) : (
                        <Facebook className="h-4 w-4" />
                      )}
                    </a>
                  ) : (
                    <span
                      key={social.labelBn}
                      title="শীঘ্রই যুক্ত হবে"
                      aria-label={`${social.labelBn} — শীঘ্রই`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-dashed border-bronze-400/25 text-brand-100/40"
                    >
                      {social.icon === 'messenger' ? (
                        <MessageCircle className="h-4 w-4" />
                      ) : (
                        <Facebook className="h-4 w-4" />
                      )}
                    </span>
                  )
                )
              ) : (
                <>
                  <span
                    title="শীঘ্রই যুক্ত হবে"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-dashed border-bronze-400/25 text-brand-100/40"
                  >
                    <Facebook className="h-4 w-4" />
                  </span>
                  <span
                    title="শীঘ্রই যুক্ত হবে"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-dashed border-bronze-400/25 text-brand-100/40"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </span>
                </>
              )}
            </div>
          </div>

          {/* সেবা */}
          <div className="col-span-1 lg:col-span-3">
            <h4 className="text-xs font-bold uppercase tracking-widest text-white">সেবা</h4>
            <ul className="mt-2 grid gap-y-0.5 text-[12px] sm:mt-2.5 sm:block sm:space-y-1.5 sm:text-[13px]">
              {serviceLinks.map((s) => (
                <li key={s.id}>
                  <Link
                    href={serviceHref[s.slug] ?? `/${s.slug}`}
                    className="text-brand-100/70 transition-colors hover:text-white"
                  >
                    {s.nameBn}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* কোম্পানি */}
          <div className="col-span-1 lg:col-span-2">
            <h4 className="text-xs font-bold uppercase tracking-widest text-white">কোম্পানি</h4>
            <ul className="mt-2 grid gap-y-0.5 text-[12px] sm:mt-2.5 sm:block sm:space-y-1.5 sm:text-[13px]">
              {companyLinks.map((l) => (
                <li key={`${l.label}-${l.href}`}>
                  <Link href={l.href} className="text-brand-100/70 transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

        </div>

        {highlightFacebook && (
          <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-2xl border border-accent-300/30 bg-brand-900/70 px-4 py-4 sm:flex-row sm:px-5">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent-300">
                <Facebook className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-bold text-white sm:text-base">
                আমাদের আপডেট পেতে Facebook-এ যুক্ত হন
              </p>
            </div>
            <a
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-400 px-5 text-sm font-extrabold text-brand-950 transition-colors hover:bg-accent-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-900 sm:w-auto"
            >
              <Facebook className="h-4 w-4" aria-hidden="true" />
              Facebook পেজে যুক্ত হোন
            </a>
          </div>
        )}

        <div className="mt-4 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-brand-100/60 max-sm:mt-3 max-sm:pt-2 sm:flex-row">
          <p>© {currentYear} Mymensingh Sheba (ময়মনসিংহ সেবা)। সর্বস্বত্ব সংরক্ষিত।</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link href="/privacy" className="underline-offset-2 hover:text-white hover:underline">
              গোপনীয়তা নীতি
            </Link>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-300" />
              অ্যাডমিন-যাচাইকৃত স্থানীয় প্ল্যাটফর্ম
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}