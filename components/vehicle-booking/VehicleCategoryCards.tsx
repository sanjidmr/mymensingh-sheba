'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ServiceCard from '@/components/home/ServiceCard';
import { fetchServiceListings } from '@/lib/catalog-service';
import { vehicleToPreviewCard } from '@/lib/home-preview';
import { areaFilterGroupMulti, applyFilters, type FilterGroup, type FilterState } from '@/lib/directory-filters';
import { areaNames, tagLabels, VEHICLE_KINDS, type ServiceListing } from '@/lib/catalog-types';
import DirectorySearchBar from '@/components/directory/DirectorySearchBar';
import { vehicleKindOf } from '@/app/gari-auto-cng/[slug]/VehicleParts';

export default function VehicleCategoryCards({ className = '' }: { className?: string }) {
  const [listings, setListings] = useState<ServiceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterState>({});

  useEffect(() => {
    let active = true;
    void fetchServiceListings('vehicle', true)
      .then((rows) => {
        if (active) setListings(rows);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'যানবাহনের তালিকা লোড করা যায়নি।');
        }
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
      id: 'vehicleKind',
      labelBn: 'যানের ধরন',
      type: 'single',
      optionsAreTaxonomy: true,
      options: VEHICLE_KINDS.map((kind) => ({ id: kind, labelBn: kind })),
    },
    ...(listings.length > 0
      ? [areaFilterGroupMulti(listings.flatMap((listing) => listing.areaIds))]
      : []),
  ], [listings]);

  const visibleListings = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const searched = listings.filter((listing) => {
      if (!needle) return true;
      const content = [
        listing.titleBn,
        listing.subtitleBn,
        listing.summaryBn,
        listing.descriptionBn,
        listing.modelNameBn,
        listing.modelYear,
        listing.operatorBn,
        listing.destinationBn,
        areaNames(listing.areaIds),
        ...tagLabels(listing.tags),
      ].filter(Boolean).join(' ').toLocaleLowerCase();
      return content.includes(needle);
    });
    return applyFilters(
      searched,
      filterGroups,
      filters,
      (listing) => ({
        areaIds: listing.areaIds,
        values: { vehicleKind: vehicleKindOf(listing) ?? undefined },
      }),
      (_listing, record, selectedAreas) =>
        selectedAreas.some((area) => record.areaIds?.includes(area))
    );
  }, [filters, filterGroups, listings, query]);

  return (
    <div className={className}>
      <DirectorySearchBar
        value={query}
        onChange={setQuery}
        placeholder="গাড়ির মডেল, ধরন বা এলাকা দিয়ে খুঁজুন"
        filterGroups={filterGroups}
        filterState={filters}
        onFilterStateChange={setFilters}
        resultCount={visibleListings.length}
        resultNoun="টি যানবাহন"
        tone="narrow"
        inlineAction={
          <Link
            href="/dashboard/service-listings/new?group=vehicle"
            className="inline-flex min-h-[46px] w-full items-center justify-center rounded-lg border border-brand-200 bg-brand-50 px-3 text-center text-xs font-bold text-brand-800 transition-colors hover:bg-brand-100 sm:min-h-[42px] sm:w-auto sm:text-sm"
          >
            আপনার গাড়ি ভাড়া দিন
          </Link>
        }
      />
      {error && <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
      {loading ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="aspect-[4/5] animate-pulse rounded-xl border border-brand-100 bg-mist-100" />
          ))}
        </div>
      ) : visibleListings.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-brand-200 bg-white px-6 py-10 text-center text-sm text-ink-500">
          {listings.length ? 'এই অনুসন্ধান বা বাছাইয়ে কোনো যানবাহন পাওয়া যায়নি।' : 'এই মুহূর্তে কোনো প্রকাশিত গাড়ি, অটো বা CNG তালিকা নেই।'}
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {visibleListings.map((listing) => (
            <li key={listing.id} className="min-w-0">
              <ServiceCard card={vehicleToPreviewCard(listing)} compact />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
