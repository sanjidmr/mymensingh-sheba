'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import ServiceCard from '@/components/home/ServiceCard';
import {
  loadToletCards,
  loadDonorCards,
  loadTutorCards,
  loadVehicleCards,
  loadMarketCards,
  loadNewsCards,
  loadCommunityPostCards,
} from '@/components/home/section-loaders';
import type { HomePreviewCard } from '@/lib/home-preview';
import { QueryCacheRestoringContext } from '@/lib/query-cache-context';
import { useNearViewport } from '@/hooks/use-near-viewport';
import VehicleCategoryCards from '@/components/vehicle-booking/VehicleCategoryCards';
import DonorCard from '@/components/blood-donor/DonorCard';
import TutorCard from '@/components/home-tutor/TutorCard';
import { fetchPublishedDonors } from '@/lib/blood-donor-service';
import { fetchPublishedTutors } from '@/lib/home-tutor-service';

/** Serialisable loader keys. Resolved HERE (client) rather than passed from
 *  the page, because a Server Component may not hand a function to a Client
 *  Component — passing `load={loadToletCards}` down from HomePage 500'd. */
export type ServiceRowSource =
  | 'tolet'
  | 'donor'
  | 'tutor'
  | 'vehicle'
  | 'market'
  | 'news'
  | 'posts';

const ROW_LOADERS = {
  tolet: loadToletCards,
  donor: loadDonorCards,
  tutor: loadTutorCards,
  vehicle: loadVehicleCards,
  market: loadMarketCards,
  news: loadNewsCards,
  posts: loadCommunityPostCards,
} satisfies Record<ServiceRowSource, () => Promise<HomePreviewCard[]>>;

interface ServiceRowSectionProps {
  kicker: string;
  title: string;
  href: string;
  /** Async source (live listings) — resolved to a loader in this component */
  source?: ServiceRowSource;
  /** Static card list — used when there is no live loader yet */
  cards?: HomePreviewCard[];
  tone?: 'white' | 'mist';
  /** Text tone of the card bodies (e.g. red for the রক্তদাতা row) */
  cardTone?: 'default' | 'red';
  /** Skip the card media area entirely (no photo / no avatar placeholder) */
  hideImage?: boolean;
  /** Show demo photos on the cards (falls back to the imageless look when off) */
  withImage?: boolean;
  /** Demo photo pool — cycled across the cards in this row */
  demoImages?: string[];
  count?: number;
  hideKickerOnMobile?: boolean;
}

/**
 * ServiceRowSection — a light, compact homepage band: one service + its
 * latest entries in a single row of small cards (5 across on desktop).
 * Rows either show demo photos (`withImage` + `demoImages`) or stay text-only;
 * the blood-donor row stays imageless on purpose (privacy).
 */
export default function ServiceRowSection({
  kicker,
  title,
  href,
  source,
  cards,
  tone = 'white',
  cardTone = 'default',
  hideImage = false,
  withImage = false,
  demoImages = [],
  count = 6,
  hideKickerOnMobile = false,
}: ServiceRowSectionProps) {
  const isRestoring = useContext(QueryCacheRestoringContext);
  const { ref, isNearViewport } = useNearViewport<HTMLElement>();
  const imageMode = withImage && !hideImage;

  const isVehicleRental = source === 'vehicle';
  const load = source ? ROW_LOADERS[source] : undefined;
  const query = useQuery({
    queryKey: ['home-preview', source],
    queryFn: () => {
      if (!load) throw new Error('A home preview source is required.');
      return load();
    },
    enabled:
      !isVehicleRental &&
      source !== 'donor' &&
      source !== 'tutor' &&
      Boolean(load) &&
      !isRestoring &&
      isNearViewport,
    meta: { persist: true },
  });
  const donorQuery = useQuery({
    queryKey: ['home-directory-donors'],
    queryFn: () => fetchPublishedDonors(),
    enabled: source === 'donor' && !isRestoring && isNearViewport,
  });
  const tutorQuery = useQuery({
    queryKey: ['home-directory-tutors'],
    queryFn: () => fetchPublishedTutors({ throwOnError: true }),
    enabled: source === 'tutor' && !isRestoring && isNearViewport,
  });
  const items = isVehicleRental ? [] : cards ?? query.data ?? null;
  const activeError = query.error;
  const error = activeError
    ? activeError instanceof Error
      ? activeError.message
      : 'তথ্য লোড করা যায়নি।'
    : '';

  const shown = (items ?? []).slice(0, count);
  const loading = items === null && !error;
  const directoryLoading =
    source === 'donor' ? donorQuery.isLoading : source === 'tutor' ? tutorQuery.isLoading : false;
  const directoryError =
    source === 'donor'
      ? donorQuery.error
      : source === 'tutor'
        ? tutorQuery.error
        : null;

  /**
   * How many of the fetched cards each breakpoint shows.
   * Phone  -> four cards, two tidy rows of two (cards 5–6 stay off-screen).
   * sm+    -> all six cards in two rows of three.
   * lg+    -> five cards across, the desktop row.
   */
  const visibilityAt = (index: number) => {
    if (index === 4) return 'max-sm:hidden';
    if (index === 5) return 'hidden lg:block';
    return '';
  };

  return (
    <section
      ref={ref}
      aria-label={title}
      className={
        tone === 'mist'
          ? 'border-b border-brand-100/70 bg-mist-50'
          : 'border-b border-brand-100/70 bg-white'
      }
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
        {/* Header — centered on mobile, left-aligned on larger screens */}
        <div className="text-center sm:text-left">
          <span className={`inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-brand-600 sm:text-xs ${hideKickerOnMobile ? 'max-sm:hidden' : ''}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" aria-hidden="true" />
            {kicker}
          </span>
          <h2 className="mx-auto mt-2 max-w-2xl text-xl font-extrabold leading-tight tracking-tight text-ink-900 sm:mx-0 sm:text-2xl lg:text-[1.7rem]">
            {title}
          </h2>
        </div>

        {/* Cards */}
        {isVehicleRental ? (
          <VehicleCategoryCards className="mt-4" />
        ) : source === 'donor' ? (
          directoryLoading ? (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-xl border border-brand-100 bg-mist-100" />
              ))}
            </div>
          ) : directoryError ? (
            <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              রক্তদাতাদের তালিকা লোড করা যায়নি।
            </p>
          ) : (donorQuery.data?.length ?? 0) > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
              {donorQuery.data!.slice(0, 6).map((donor) => (
                <DonorCard key={donor.id} donor={donor} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-white px-6 py-8 text-center text-sm text-ink-500">
              এই মুহূর্তে কোনো রক্তদাতা তালিকাভুক্ত নেই।
            </div>
          )
        ) : source === 'tutor' ? (
          directoryLoading ? (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="aspect-[4/5] animate-pulse rounded-xl border border-brand-100 bg-mist-100" />
              ))}
            </div>
          ) : directoryError ? (
            <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              গৃহশিক্ষকদের তালিকা লোড করা যায়নি।
            </p>
          ) : (tutorQuery.data?.length ?? 0) > 0 ? (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
              {tutorQuery.data!.slice(0, 4).map((tutor) => (
                <TutorCard key={tutor.id} tutor={tutor} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-white px-6 py-8 text-center text-sm text-ink-500">
              এই মুহূর্তে কোনো গৃহশিক্ষক তালিকাভুক্ত নেই।
            </div>
          )
        ) : error ? (
          <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </p>
        ) : loading ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 lg:gap-3">
            {Array.from({ length: count }).map((_, i) => (
              <div
                key={i}
                className={`overflow-hidden rounded-lg border border-brand-100/80 bg-white sm:rounded-xl ${visibilityAt(i)}`}
              >
                <div className="aspect-[4/3] animate-pulse bg-brand-100/60" />
                <div className="space-y-2 p-2 sm:p-3">
                  <div className="h-3 w-4/5 animate-pulse rounded-sm bg-brand-100/60" />
                  <div className="h-3 w-2/3 animate-pulse rounded-sm bg-brand-100/50" />
                </div>
              </div>
            ))}
          </div>
        ) : shown.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 lg:gap-3">
            {shown.map((card, index) => (
                  <ServiceCard
                    key={card.id}
                    card={
                      imageMode && demoImages.length > 0 && !card.imageUrl
                        ? { ...card, imageUrl: demoImages[index % demoImages.length] }
                        : card
                    }
                    imageless={!imageMode}
                    compact
                    hideImage={imageMode ? false : hideImage}
                    tone={cardTone}
                    className={visibilityAt(index)}
                  />
                ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-brand-200 bg-white px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink-500">
              এই মুহূর্তে কোনো তালিকা নেই। কিছুক্ষণ পরে আবার দেখুন।
            </p>
          </div>
        )}

        {/* See-more — bottom of every row */}
        {source !== 'vehicle' && (
          <div className="mt-5 flex justify-center">
            <Link
              href={href}
              className="group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-6 py-2.5 text-sm font-bold text-brand-700 transition-colors hover:border-brand-300 hover:bg-mist-50"
            >
              আরও দেখুন
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}