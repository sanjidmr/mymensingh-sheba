'use client';

import Link from 'next/link';
import {
  Facebook,
  MessageCircle,
  MessagesSquare,
  MapPin,
  Megaphone,
  Layers,
  PenSquare,
  Star,
} from 'lucide-react';
import { FACEBOOK_MESSENGER_URL, FACEBOOK_PAGE_URL, PUBLIC_WHATSAPP_URL } from '@/lib/site-contact';

export default function CommunityInviteSection() {
  const actionClass =
    'inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold text-white transition-colors hover:border-white/35 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-10 sm:w-auto sm:min-w-36 sm:gap-2 sm:px-3 sm:text-xs';

  return (
    <section
      id="community"
      aria-labelledby="community-heading"
      className="border-y border-brand-100 bg-mist-50"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-brand-900/10 bg-brand-800 px-5 py-7 shadow-[0_16px_40px_rgba(20,45,38,0.12)] sm:px-8 sm:py-9">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-white/90 sm:text-sm">
              <MessagesSquare className="h-4 w-4" aria-hidden="true" />
              ময়মনসিংহ কমিউনিটি
            </p>
            <h2
              id="community-heading"
              className="mt-4 text-2xl font-extrabold leading-snug tracking-tight text-white sm:text-3xl lg:text-4xl"
            >
              আপনার সেবা ও তথ্য পৌঁছে দিন পুরো ময়মনসিংহে
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
              স্থানীয় সেবা খুঁজুন, নিজের তথ্য যোগ করুন—প্রশ্ন ও সহযোগিতায় আমরা পাশে আছি।
            </p>
            <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium text-white/85 sm:text-sm">
              <li className="inline-flex items-center gap-1.5"><Megaphone className="h-4 w-4 text-accent-300" aria-hidden="true" />স্থানীয় মানুষের কাছে পৌঁছান</li>
              <li className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-accent-300" aria-hidden="true" />এলাকাভিত্তিক তথ্য</li>
              <li className="inline-flex items-center gap-1.5"><Layers className="h-4 w-4 text-accent-300" aria-hidden="true" />দরকারি সেবা এক জায়গায়</li>
            </ul>
          </div>
          <div className="mx-auto mt-6 grid max-w-5xl grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-center sm:gap-2.5">
            <Link href="/register" className={actionClass}>
              <PenSquare className="h-3.5 w-3.5 shrink-0 text-accent-300" aria-hidden="true" />
              সেবা যোগ করুন
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('mms:open-review'))}
              className={actionClass}
            >
              <Star className="h-3.5 w-3.5 shrink-0 text-accent-300" aria-hidden="true" />
              রিভিউ দিন
            </button>
            <Link href="/contact" className={actionClass}>
              <MessageCircle className="h-3.5 w-3.5 shrink-0 text-accent-300" aria-hidden="true" />
              যোগাযোগ
            </Link>
            <a href={FACEBOOK_MESSENGER_URL} target="_blank" rel="noopener noreferrer" className={actionClass}>
              <MessagesSquare className="h-3.5 w-3.5 shrink-0 text-accent-300" aria-hidden="true" />
              Facebook মেসেজ
            </a>
            <a
              href={PUBLIC_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`${actionClass} col-span-2 mx-auto w-1/2 sm:col-span-1 sm:mx-0 sm:w-auto`}
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0 text-accent-300" aria-hidden="true" />
              WhatsApp মেসেজ
            </a>
          </div>
          <div className="mt-6 border-t border-white/15 pt-5 sm:mt-7 sm:pt-6">
            <a
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 max-w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-center text-xs font-semibold text-white/90 transition-colors hover:bg-white/15"
            >
              <Facebook className="h-4 w-4 text-accent-300" aria-hidden="true" />
              নতুন সব আপডেট পেতে Facebook-এ ফলো করুন বা যুক্ত হন
            </a>
          </div>
          <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t border-white/15 pt-6 text-center sm:mt-7 sm:flex-row sm:pt-7 sm:text-left">
            <div className="min-w-0">
              <p className="text-lg font-extrabold text-white sm:text-xl">ময়মনসিংহের না জানা ইতিহাস জানুন</p>
              <p className="mt-1 text-sm leading-relaxed text-white/80">
                নদী, শিক্ষা ও সংস্কৃতির সমৃদ্ধ ইতিহাসে ময়মনসিংহকে আরও কাছ থেকে জানুন।
              </p>
            </div>
            <Link
              href="/mymensingh"
              className="inline-flex min-h-14 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-accent-400 px-6 text-base font-extrabold text-brand-950 shadow-md transition-colors hover:bg-accent-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto sm:min-w-56 sm:text-lg"
            >
              ময়মনসিংহ পরিচিতি
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
