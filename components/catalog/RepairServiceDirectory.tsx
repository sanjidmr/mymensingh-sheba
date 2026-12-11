'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import PublicServiceListingContact from '@/components/catalog/PublicServiceListingContact';
import { ListingMedia } from '@/components/catalog/CatalogCards';
import { fetchServiceListings } from '@/lib/catalog-service';
import { areaNames, tagLabels, type ServiceListing } from '@/lib/catalog-types';
import DirectorySearchBar from '@/components/directory/DirectorySearchBar';
import { areaFilterGroupMulti, applyFilters, type FilterGroup, type FilterState } from '@/lib/directory-filters';

const REPAIR_CATEGORIES = [
  { key: 'ac_repair', label: 'AC মেরামত' },
  { key: 'fridge_repair', label: 'ফ্রিজ মেরামত' },
] as const;

type RepairListing = { category: (typeof REPAIR_CATEGORIES)[number]['key']; listing: ServiceListing };

export default function RepairServiceDirectory() {
  const [rows, setRows] = useState<RepairListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterState>({});

  useEffect(() => {
    let active = true;
    Promise.all(REPAIR_CATEGORIES.map(async ({ key }) => ({
      category: key,
      rows: await fetchServiceListings(key, true),
    })))
      .then((groups) => {
        if (active) setRows(groups.flatMap(({ category, rows: listings }) =>
          listings.map((listing) => ({ category, listing }))
        ));
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'মেরামত সেবার তালিকা লোড করা যায়নি।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filterGroups = useMemo<FilterGroup[]>(() => [
    {
      id: 'category',
      labelBn: 'সেবার ধরন',
      type: 'single',
      options: REPAIR_CATEGORIES.map(({ key, label }) => ({ id: key, labelBn: label })),
    },
    ...(rows.length > 0
      ? [areaFilterGroupMulti(rows.flatMap(({ listing }) => listing.areaIds))]
      : []),
  ], [rows]);

  const visibleRows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const searched = rows.filter(({ listing }) => {
      if (!needle) return true;
      return [
        listing.titleBn,
        listing.subtitleBn,
        listing.summaryBn,
        listing.descriptionBn,
        listing.addressBn,
        areaNames(listing.areaIds),
        ...tagLabels(listing.tags),
      ].filter(Boolean).join(' ').toLocaleLowerCase().includes(needle);
    });
    return applyFilters(
      searched,
      filterGroups,
      filters,
      ({ category, listing }) => ({
        areaIds: listing.areaIds,
        values: { category, tags: listing.tags },
      }),
      (_row, record, selectedAreas) =>
        selectedAreas.some((area) => record.areaIds?.includes(area))
    );
  }, [filterGroups, filters, query, rows]);

  return (
    <main className="min-h-screen bg-mist-50">
      <Navbar />
      <div className="mx-auto max-w-6xl px-3 py-6 sm:px-5">
        <header className="mb-5">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-700">ময়মনসিংহ শেবা</p>
          <h1 className="mt-1 text-2xl font-black text-ink-900">AC ও ফ্রিজ মেরামত</h1>
          <p className="mt-1 text-sm text-ink-500">প্রকাশিত সেবাদাতার তথ্য দেখুন এবং সরাসরি যোগাযোগ করুন।</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {REPAIR_CATEGORIES.map((category) => (
              <Link key={category.key} href={`/service-listings/${category.key}`} className="inline-flex min-h-10 items-center rounded-lg border border-brand-200 bg-white px-3 text-sm font-bold text-brand-800">
                শুধু {category.label}
              </Link>
            ))}
          </div>
        </header>

        <DirectorySearchBar
          value={query}
          onChange={setQuery}
          placeholder="সেবার নাম, বিবরণ বা এলাকা দিয়ে খুঁজুন"
          filterGroups={filterGroups}
          filterState={filters}
          onFilterStateChange={setFilters}
          resultCount={visibleRows.length}
          resultNoun="টি তালিকা"
          tone="narrow"
        />
        {error && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {loading ? (
          <p className="py-12 text-center text-sm text-ink-500">তালিকা লোড হচ্ছে…</p>
        ) : visibleRows.length === 0 ? (
          <p className="mt-4 rounded-xl border border-brand-100 bg-white p-8 text-center text-sm text-ink-500">
            {rows.length ? 'এই অনুসন্ধান বা বাছাইয়ে কোনো তালিকা পাওয়া যায়নি।' : 'এখনো কোনো প্রকাশিত মেরামত সেবার তালিকা নেই।'}
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {visibleRows.map(({ category, listing }) => (
              <article key={listing.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-brand-100 bg-white">
                <Link href={`/service-listings/${category}/${listing.slug}`} className="block">
                  {(listing.imageUrl || listing.photos?.[0]) && (
                    <div className="aspect-[16/10] max-h-40 overflow-hidden bg-mist-100 sm:max-h-48">
                      <ListingMedia src={listing.imageUrl || listing.photos?.[0]} alt={listing.titleBn} label={listing.titleBn} />
                    </div>
                  )}
                  <div className="p-3 sm:p-4">
                    <p className="text-[10px] font-bold text-brand-700 sm:text-[11px]">{REPAIR_CATEGORIES.find((item) => item.key === category)?.label}</p>
                    <h2 className="mt-1 line-clamp-2 text-sm font-extrabold leading-snug text-ink-900 sm:text-base">{listing.titleBn}</h2>
                    {listing.subtitleBn && <p className="mt-1 line-clamp-1 text-xs font-semibold text-ink-700">{listing.subtitleBn}</p>}
                    {(listing.descriptionBn || listing.summaryBn) && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-600">{listing.descriptionBn || listing.summaryBn}</p>
                    )}
                    {(areaNames(listing.areaIds) || listing.addressBn) && (
                      <p className="mt-2 line-clamp-1 text-[10px] text-ink-500 sm:text-xs">
                        {[areaNames(listing.areaIds), listing.addressBn].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                </Link>
                <div className="mt-auto border-t border-brand-50 p-2.5 sm:p-3">
                  <PublicServiceListingContact category={category} slug={listing.slug} listingId={listing.id} />
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
