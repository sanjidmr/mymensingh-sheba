'use client';

import Link from 'next/link';
import {
  MessageCircle,
  MessagesSquare,
  MapPin,
  Megaphone,
  Layers,
  PenSquare,
  Star,
  Workflow,
} from 'lucide-react';
import { FACEBOOK_MESSENGER_URL, PUBLIC_WHATSAPP_URL } from '@/lib/site-contact';
import FacebookUpdatesLink from '@/components/site/FacebookUpdatesLink';

export default function CommunityInviteSection() {
  const actionClass =
    'inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-brand-100 bg-white px-2 text-[11px] font-bold text-ink-950 transition-colors hover:bg-mist-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-3 sm:text-sm';

  return (
    <section
      id="community"
      aria-labelledby="community-heading"
      className="border-b border-brand-600 bg-brand-600"
    >
      <div className="mx-auto w-full max-w-4xl px-4 py-7 text-center sm:px-6 sm:py-9 lg:px-8">
        <p className="text-xs font-semibold text-white/85 sm:text-sm">ময়মনসিংহ কমিউনিটি</p>
        <h2
          id="community-heading"
          className="mx-auto mt-2 max-w-2xl text-xl font-extrabold leading-snug tracking-tight text-white sm:text-2xl lg:text-3xl"
        >
          আপনার সেবা, আপনার তথ্য — পৌঁছে দিন পুরো ময়মনসিংহে
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-[13px] leading-relaxed text-white sm:text-sm">
          ময়মনসিংহের প্রয়োজনীয় সেবা খুঁজুন, নিজের সেবা বা তথ্য যোগ করুন—প্রশ্ন ও সহযোগিতায় আমরা পাশে আছি।
        </p>
        <FacebookUpdatesLink
          tone="dark"
          labelClassName="text-xs font-semibold sm:text-sm"
          className="mx-auto mt-3 justify-center [&>a]:min-h-9 [&>a]:px-2.5 [&>a]:text-xs [&>a_svg]:h-4 [&>a_svg]:w-4"
        />
        <ul className="mx-auto mt-4 flex max-w-2xl flex-wrap justify-center gap-x-4 gap-y-2 text-[11px] font-medium text-white/90 sm:text-xs">
          <li className="inline-flex items-center gap-1.5"><Megaphone className="h-3.5 w-3.5" aria-hidden="true" />স্থানীয় মানুষের কাছে পৌঁছান</li>
          <li className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />এলাকাভিত্তিক তথ্য</li>
          <li className="inline-flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" aria-hidden="true" />দরকারি সেবা এক জায়গায়</li>
        </ul>
        <div className="mx-auto mt-4 grid max-w-2xl grid-cols-2 gap-2 sm:flex sm:justify-center sm:flex-wrap">
          <Link href="/register" className={actionClass}>
            <PenSquare className="h-4 w-4 shrink-0 text-brand-950" aria-hidden="true" />
            <span className="truncate">সেবা যোগ করুন</span>
          </Link>
          <Link href="/how-it-works" className={actionClass}>
            <Workflow className="h-4 w-4 shrink-0 text-brand-950" aria-hidden="true" />
            <span className="truncate">ব্যবহারের নিয়ম</span>
          </Link>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('mms:open-review'))}
            className={actionClass}
          >
            <Star className="h-4 w-4 shrink-0 text-brand-950" aria-hidden="true" />
            <span className="truncate">রিভিউ দিন</span>
          </button>
          <Link href="/contact" className={actionClass}>
            <MessageCircle className="h-4 w-4 shrink-0 text-brand-950" aria-hidden="true" />
            <span className="truncate">যোগাযোগ</span>
          </Link>
          <a
            href={FACEBOOK_MESSENGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={actionClass}
          >
            <MessagesSquare className="h-4 w-4 shrink-0 text-brand-950" aria-hidden="true" />
            <span className="truncate">Facebook মেসেজ</span>
          </a>
          <a
            href={PUBLIC_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={actionClass}
          >
            <MessageCircle className="h-4 w-4 shrink-0 text-brand-950" aria-hidden="true" />
            <span className="truncate">WhatsApp মেসেজ</span>
          </a>
        </div>
        <div className="mx-auto mt-5 max-w-md border-t border-white/20 pt-4">
          <p className="text-[15px] font-extrabold text-white sm:text-lg">
            ময়মনসিংহের না জানা ইতিহাস জানুন
          </p>
          <p className="mt-1 text-xs leading-relaxed text-white/90 sm:text-sm">
            নদী, শিক্ষা ও সংস্কৃতির সমৃদ্ধ ইতিহাসে ময়মনসিংহকে আরও কাছ থেকে জানুন।
          </p>
          <Link
            href="/mymensingh"
            className="mt-3 inline-flex min-h-12 items-center justify-center rounded-lg border border-brand-950 bg-brand-950 px-5 text-[15px] font-extrabold text-white shadow-sm transition-colors hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:min-h-13 sm:px-6 sm:text-base"
          >
            ময়মনসিংহ পরিচিতি
          </Link>
        </div>
      </div>
    </section>
  );
}
