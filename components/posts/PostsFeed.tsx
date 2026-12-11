'use client';

/**
 * `/posts` — the community feed.
 *
 * The feed combines only approved jobs, marketplace items, coaching listings,
 * and WiFi listings. Its category tabs and facets never include other services.
 *
 * Relative timestamps wait for the client clock so the first server and client
 * render stays identical.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MapPin, Plus } from 'lucide-react';
import Navbar from '@/components/Navbar';
import { ListingMedia } from '@/components/catalog/CatalogCards';
import DirectorySearchBar from '@/components/directory/DirectorySearchBar';
import { fetchApprovedPosts, fetchServiceListings } from '@/lib/catalog-service';
import { areaFilterGroupMulti, applyFilters, type FilterGroup, type FilterState } from '@/lib/directory-filters';
import { POST_ROUTE } from '@/lib/dashboard';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  areaNames,
  bnDate,
  bnRelativeTime,
  bnTaka,
  bnTakaRange,
  COACHING_CATEGORIES,
  tagLabels,
  tagLabel,
  toBn,
  type CommunityPost,
  type PostKind,
  type ServiceListing,
} from '@/lib/catalog-types';
import { getAreaById } from '@/lib/locations';
import { useClientNow } from '@/hooks/use-client-now';

// ---------------------------------------------------------------------------
// Category filter
// ---------------------------------------------------------------------------

type FeedCategory = PostKind | 'coaching' | 'wifi';
type FeedChip = FeedCategory;

const CHIPS: { id: FeedChip; label: string }[] = [
  { id: 'buy_sell', label: 'কেনাবেচা' },
  { id: 'job', label: 'চাকরি' },
  { id: 'coaching', label: 'কোচিং' },
  { id: 'wifi', label: 'WiFi সার্ভিস' },
];

const CATEGORY_LABEL: Record<FeedCategory, string> = {
  job: 'চাকরি',
  buy_sell: 'কেনাবেচা',
  coaching: 'কোচিং',
  wifi: 'WiFi সার্ভিস',
};

const CATEGORY_BADGE: Record<FeedCategory, string> = {
  job: 'bg-accent-100 text-brand-900 ring-1 ring-accent-200',
  buy_sell: 'bg-bronze-50 text-bronze-700 ring-1 ring-bronze-200',
  coaching: 'bg-brand-50 text-brand-800 ring-1 ring-brand-100',
  wifi: 'bg-mist-100 text-ink-700 ring-1 ring-mist-200',
};

interface FeedItem {
  id: string;
  category: FeedCategory;
  href: string;
  title: string;
  image?: string;
  excerpt?: string;
  createdAt: string;
  publishedAt?: string;
  author?: string;
  organization?: string;
  areaIds: string[];
  priceLine?: string;
  deadline?: string;
  facetId?: string;
  facetLabel?: string;
  tags: string[];
}

function communityFeedItem(post: CommunityPost): FeedItem {
  return {
    id: post.id,
    category: post.kind,
    href: `${POST_ROUTE[post.kind]}/${post.slug}`,
    title: post.titleBn,
    image: post.coverImageUrl,
    excerpt: post.summaryBn || post.bodyBn,
    createdAt: post.createdAt,
    publishedAt: post.publishedAt,
    author: post.authorName?.trim() || 'সদস্য',
    organization: post.organizationBn,
    areaIds: post.areaId ? [post.areaId] : [],
    priceLine: post.kind === 'buy_sell'
      ? bnTaka(post.price)
      : bnTakaRange(post.salaryMin, post.salaryMax),
    deadline: post.kind === 'job' && post.deadline ? bnDate(post.deadline) : undefined,
    facetId: post.category,
    facetLabel: post.category ? tagLabel(post.category) : undefined,
    tags: post.tags.filter((tag) => tag && tag !== post.category).slice(0, 4),
  };
}

function serviceFeedItem(listing: ServiceListing, category: 'coaching' | 'wifi'): FeedItem {
  const coachingCategory = COACHING_CATEGORIES.find((item) => item.id === listing.coachingCategory);
  const priceLine = category === 'coaching'
    ? bnTakaRange(listing.monthlyFeeMin, listing.monthlyFeeMax)
    : bnTakaRange(listing.priceMin, listing.priceMax);
  return {
    id: listing.id,
    category,
    href: `/${category}/${listing.slug}`,
    title: listing.titleBn,
    image: listing.imageUrl || listing.logoUrl,
    excerpt: listing.summaryBn || listing.descriptionBn,
    createdAt: listing.createdAt,
    areaIds: listing.areaIds,
    priceLine: priceLine
      ? `${priceLine}${category === 'coaching' ? ' /মাস' : ''}`
      : category === 'wifi' && listing.speedMbps
        ? `${toBn(listing.speedMbps)} Mbps`
        : undefined,
    facetId: category === 'coaching'
      ? listing.coachingCategory
      : listing.speedMbps != null
        ? String(listing.speedMbps)
        : listing.tags[0],
    facetLabel: category === 'coaching'
      ? coachingCategory?.labelBn
      : listing.speedMbps != null
        ? `${toBn(listing.speedMbps)} Mbps`
        : listing.tags[0] ? tagLabel(listing.tags[0]) : undefined,
    tags: tagLabels(listing.tags).slice(0, 4),
  };
}

// ---------------------------------------------------------------------------
// One feed card
// ---------------------------------------------------------------------------

function FeedCard({ item, now }: { item: FeedItem; now?: number }) {
  const area = item.areaIds
    .map((areaId) => getAreaById(areaId)?.nameBn)
    .filter(Boolean)
    .join(' · ');
  const time = bnRelativeTime(item.publishedAt || item.createdAt, now);

  return (
    <article className="group overflow-hidden rounded-xl border border-brand-100 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-bronze-300 hover:shadow-md hover:shadow-brand-900/[0.07] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600">
      <Link href={item.href} className="block">
        {item.image && (
          // 16:9 on a phone; capped on wide screens, where a full-width 16:9
          // would otherwise stretch the photo to ~400px and turn every card
          // into a billboard. `object-cover` crops instead of distorting.
          <div className="relative aspect-[16/9] max-h-[240px] w-full overflow-hidden bg-mist-100">
            <ListingMedia
              src={item.image}
              alt={item.title}
              label={item.title}
              imgClassName="transition-transform duration-500 group-hover:scale-[1.02]"
            />

          </div>
        )}

        <div className="p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-md px-1.5 py-[3px] text-[10px] font-extrabold ${CATEGORY_BADGE[item.category]}`}>
              {CATEGORY_LABEL[item.category]}
            </span>
            {item.facetLabel && (
              <span className="rounded-md bg-mist-100 px-1.5 py-[3px] text-[10px] font-semibold text-ink-600">
                {item.facetLabel}
              </span>
            )}
            {time && <span className="ml-auto text-[11px] text-ink-400">{time}</span>}
          </div>

          <h2 className="mt-2 line-clamp-2 text-[15px] font-bold leading-snug text-ink-900 transition-colors group-hover:text-brand-800 sm:text-[17px]">
            {item.title}
          </h2>

          {item.excerpt && (
            <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-500 sm:text-[13.5px]">
              {item.excerpt}
            </p>
          )}

          {/* The facts a reader decides on: who posted it, where, and for how
              much / by when. Nothing is invented — an absent salary or area is
              simply not rendered. */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-ink-500">
            {item.author && <span className="inline-flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700"
              >
                {item.author.slice(0, 1)}
              </span>
              <span className="truncate font-semibold text-ink-700">{item.author}</span>
            </span>}
            {item.organization && (
              <span className="min-w-0 truncate text-ink-500">• {item.organization}</span>
            )}
            {area && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-500" aria-hidden="true" />
                <span className="truncate">{area}</span>
              </span>
            )}
            {item.priceLine && (
              <span className="font-bold text-brand-700">{item.priceLine}</span>
            )}
            {item.deadline && <span className="text-ink-500">শেষ তারিখ {item.deadline}</span>}
          </div>

          {item.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-mist-100 px-2 py-0.5 text-[10.5px] font-medium text-ink-600"
                >
                  {tagLabel(tag)}
                </span>
              ))}
            </div>
          )}

          <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-brand-700">
            বিস্তারিত পড়ুন
          </span>
        </div>
      </Link>
    </article>
  );
}

/** Keeps the feed's rhythm while the three reads are still in flight. */
function CardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-xl border border-brand-100 bg-white">
      <div className="aspect-[16/9] w-full bg-mist-100" />
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="h-3 w-24 rounded bg-mist-100" />
        <div className="h-4 w-4/5 rounded bg-mist-100" />
        <div className="h-3 w-full rounded bg-mist-100" />
        <div className="h-3 w-2/5 rounded bg-mist-100" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function PostsFeed() {
  const now = useClientNow();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [active, setActive] = useState<FeedChip | null>(null);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterState>({});

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        if (!isSupabaseConfigured) throw new Error('পোস্ট সেবা এখন চালু নেই।');
        const [jobs, market, coaching, wifi] = await Promise.all([
          fetchApprovedPosts('job'),
          fetchApprovedPosts('buy_sell'),
          fetchServiceListings('coaching', true),
          fetchServiceListings('wifi', true),
        ]);
        if (cancelled) return;
        const merged = [
          ...jobs.map(communityFeedItem),
          ...market.map(communityFeedItem),
          ...coaching.map((listing) => serviceFeedItem(listing, 'coaching')),
          ...wifi.map((listing) => serviceFeedItem(listing, 'wifi')),
        ].sort(
          (a, b) =>
            new Date(b.publishedAt || b.createdAt).getTime() -
            new Date(a.publishedAt || a.createdAt).getTime()
        );
        setItems(merged);
        setLoadError('');
      } catch (cause) {
        if (!cancelled) {
          setItems([]);
          setLoadError(cause instanceof Error ? cause.message : 'পোস্ট লোড করা যায়নি।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => ({
    job: items.filter((item) => item.category === 'job').length,
    buy_sell: items.filter((item) => item.category === 'buy_sell').length,
    coaching: items.filter((item) => item.category === 'coaching').length,
    wifi: items.filter((item) => item.category === 'wifi').length,
  }), [items]);

  const scopedItems = useMemo(
    () => active === null ? items : items.filter((item) => item.category === active),
    [active, items]
  );
  const filterGroups = useMemo<FilterGroup[]>(() => {
    const facetOptions = new Map<string, string>();
    for (const item of scopedItems) {
      if (item.facetId && item.facetLabel) facetOptions.set(item.facetId, item.facetLabel);
    }
    const facets = [...facetOptions].map(([id, labelBn]) => ({ id, labelBn }));
    const areaIds = [...new Set(scopedItems.flatMap((item) => item.areaIds))];
    return [
      ...(facets.length > 1
        ? [{ id: 'facet', labelBn: 'বিভাগ / ধরন', type: 'single' as const, options: facets }]
        : []),
      ...(areaIds.length > 0 ? [areaFilterGroupMulti(areaIds)] : []),
    ];
  }, [scopedItems]);
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const searched = scopedItems.filter((item) => {
      if (!needle) return true;
      return [
        item.title,
        item.excerpt,
        item.author,
        item.organization,
        item.facetLabel,
        areaNames(item.areaIds),
        ...item.tags,
      ].filter(Boolean).join(' ').toLocaleLowerCase().includes(needle);
    });
    return applyFilters(
      searched,
      filterGroups,
      filters,
      (item) => ({ areaIds: item.areaIds, values: { facet: item.facetId } }),
      (_item, record, selectedAreas) =>
        selectedAreas.some((area) => record.areaIds?.includes(area))
    );
  }, [filterGroups, filters, query, scopedItems]);

  return (
    <>
      <Navbar />

      <header className="border-b border-brand-100 bg-white">
        <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-600">
                কমিউনিটি
              </p>
              <h1 className="mt-1 text-2xl font-extrabold leading-tight tracking-tight text-ink-900 sm:text-[28px]">
                সাম্প্রতিক পোস্ট
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500 sm:text-sm">
                কেনাবেচা, চাকরি, কোচিং ও WiFi সার্ভিসের সাম্প্রতিক পোস্ট দেখুন।
              </p>
            </div>
            <Link
              href="/dashboard/new"
              className="hidden shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              পোস্ট করুন
            </Link>
          </div>
        </div>
      </header>

      {/* Category filter stays wrapped on small screens to avoid horizontal scrolling. */}
      <div className="sticky top-16 z-30 border-b border-brand-100/80 bg-white/95 backdrop-blur-md sm:top-[4.5rem]">
        <div className="mx-auto w-full max-w-3xl px-4 py-3 sm:px-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="পোস্ট ক্যাটাগরি">
            {CHIPS.map((chip) => {
              const isActive = active === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setActive(chip.id);
                    setFilters({});
                  }}
                  aria-pressed={isActive}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                    isActive
                      ? 'border-brand-700 bg-brand-700 text-white'
                      : 'border-brand-200 bg-white text-ink-700 hover:border-brand-300 hover:bg-brand-50'
                  }`}
                >
                  {chip.label}
                  {!loading && (
                    <span
                      className={`text-[11px] font-semibold ${
                        isActive ? 'text-brand-100' : 'text-ink-400'
                      }`}
                    >
                      {toBn(counts[chip.id])}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-6">
        <div className="mb-4">
          <DirectorySearchBar
            value={query}
            onChange={setQuery}
            placeholder="পোস্টের নাম, বিবরণ বা এলাকা দিয়ে খুঁজুন"
            filterGroups={filterGroups}
            filterState={filters}
            onFilterStateChange={setFilters}
            resultCount={visible.length}
            resultNoun="টি পোস্ট"
            tone="narrow"
          />
        </div>
        {loading ? (
          <div className="flex flex-col gap-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : loadError ? (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {loadError}
          </p>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-brand-200 bg-white px-4 py-10 text-center">
            <p className="text-sm font-bold text-ink-900">
              {query || Object.values(filters).some(Boolean)
                ? 'এই অনুসন্ধান বা বাছাইয়ে কোনো পোস্ট পাওয়া যায়নি।'
                : active === null
                ? 'এখনো কোনো পোস্ট প্রকাশিত হয়নি।'
                : 'এই ক্যাটাগরিতে এখনো কোনো পোস্ট নেই।'}
            </p>
            <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-ink-500">
              মডারেটর অনুমোদনের পর প্রতিটি পোস্ট এখানে দেখা যাবে। প্রথমটি হতে পারে আপনারই।
            </p>
            <Link
              href="/dashboard/new"
              className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              পোস্ট করুন
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-3 text-[12px] text-ink-500">
              {toBn(visible.length)}টি পোস্ট
            </p>
            <div className="flex flex-col gap-3">
              {visible.map((item) => (
                <FeedCard key={`${item.category}:${item.id}`} item={item} now={now} />
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
