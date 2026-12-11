'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Car, Wrench } from 'lucide-react';
import Navbar from '@/components/Navbar';
import PublicServiceListingContact from '@/components/catalog/PublicServiceListingContact';
import { fetchServiceListings } from '@/lib/catalog-service';
import { areaNames, tagLabels, type ServiceCategory, type ServiceListing, type VehicleKind } from '@/lib/catalog-types';
import DirectorySearchBar from '@/components/directory/DirectorySearchBar';
import { areaFilterGroupMulti, applyFilters, type FilterGroup, type FilterState } from '@/lib/directory-filters';

const CATEGORY = {
  gari: { db: 'vehicle', kind: 'গাড়ি', label: 'গাড়ি' },
  auto: { db: 'vehicle', kind: 'অটো', label: 'অটো' },
  cng: { db: 'vehicle', kind: 'CNG', label: 'CNG' },
  electrician: { db: 'electrician', kind: undefined, label: 'ইলেকট্রিশিয়ান' },
  plumber: { db: 'plumber', kind: undefined, label: 'প্লাম্বার' },
  ac_repair: { db: 'ac_repair', kind: undefined, label: 'AC মেরামত' },
  fridge_repair: { db: 'fridge_repair', kind: undefined, label: 'ফ্রিজ মেরামত' },
  home_moving: { db: 'home_moving', kind: undefined, label: 'বাসা পাল্টানো' },
} as const;

export default function ServiceListingDirectory({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category: categoryKey } = use(params);
  const config = CATEGORY[categoryKey as keyof typeof CATEGORY];
  const [rows, setRows] = useState<ServiceListing[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterState>({});

  useEffect(() => {
    let active = true;
    if (!config) return () => { active = false; };
    void fetchServiceListings(config.db as ServiceCategory, true, config.kind as VehicleKind | undefined)
      .then((data) => { if (active) setRows(data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'তালিকা লোড করা যায়নি।'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [config]);

  const isVehicle = config?.db === 'vehicle';
  const filterGroups = useMemo<FilterGroup[]>(() => {
    const groups: FilterGroup[] = [];
    if (isVehicle) {
      groups.push({
        id: 'vehicleKind',
        labelBn: 'যানের ধরন',
        type: 'single',
        options: [
          { id: 'গাড়ি', labelBn: 'গাড়ি' },
          { id: 'অটো', labelBn: 'অটো' },
          { id: 'CNG', labelBn: 'CNG' },
        ],
      });
    } else {
      const tags = Array.from(new Set(rows.flatMap((row) => row.tags))).sort((a, b) => a.localeCompare(b, 'bn'));
      if (tags.length > 0) {
        groups.push({
          id: 'tag',
          labelBn: 'সেবার ধরন',
          type: 'multi',
          options: tags.map((tag) => ({ id: tag, labelBn: tag })),
        });
      }
    }
    if (rows.length > 0) groups.push(areaFilterGroupMulti(rows.flatMap((row) => row.areaIds)));
    return groups;
  }, [isVehicle, rows]);

  const visibleRows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const searched = rows.filter((row) => {
      if (!needle) return true;
      return [
        row.titleBn,
        row.subtitleBn,
        row.summaryBn,
        row.descriptionBn,
        row.modelNameBn,
        row.modelYear,
        row.driverNameBn,
        row.destinationBn,
        row.addressBn,
        areaNames(row.areaIds),
        ...tagLabels(row.tags),
      ].filter(Boolean).join(' ').toLocaleLowerCase().includes(needle);
    });
    return applyFilters(
      searched,
      filterGroups,
      filters,
      (row) => ({
        areaIds: row.areaIds,
        values: {
          vehicleKind: row.tags.find((tag) => ['গাড়ি', 'অটো', 'CNG'].includes(tag)),
          tag: row.tags,
        },
      }),
      (_row, record, selectedAreas) =>
        selectedAreas.some((area) => record.areaIds?.includes(area))
    );
  }, [filterGroups, filters, query, rows]);

  if (!config) return <main className="p-8 text-center">এই সেবার তালিকা পাওয়া যায়নি।</main>;

  return (
    <main className="min-h-screen bg-mist-50">
      <Navbar />
      <div className="mx-auto max-w-6xl px-3 py-6 sm:px-5">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-brand-700">ময়মনসিংহ শেবা</p>
            <h1 className="mt-1 text-2xl font-black text-ink-900">{config.label} সেবা তালিকা</h1>
            <p className="mt-1 text-sm text-ink-500">প্রকাশিত গ্রাহক ও অ্যাডমিন তালিকা দেখুন।</p>
          </div>
          <Link href={`/dashboard/service-listings/new/${categoryKey}`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-700 px-4 text-sm font-bold text-white">আপনার সেবা পোস্ট করুন</Link>
        </header>
        {isVehicle && <DirectorySearchBar
          value={query}
          onChange={setQuery}
          placeholder={`${config.label}, বিবরণ বা এলাকা দিয়ে খুঁজুন`}
          filterGroups={filterGroups}
          filterState={filters}
          onFilterStateChange={setFilters}
          resultCount={visibleRows.length}
          resultNoun="টি তালিকা"
          tone="narrow"
        />}
        {error && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {loading ? <p className="py-12 text-center text-sm text-ink-500">তালিকা লোড হচ্ছে…</p> : visibleRows.length === 0 ? (
          <p className="mt-4 rounded-xl border border-brand-100 bg-white p-8 text-center text-sm text-ink-500">
            {rows.length ? 'এই অনুসন্ধান বা বাছাইয়ে কোনো তালিকা পাওয়া যায়নি।' : 'এখনো কোনো প্রকাশিত তালিকা নেই।'}
          </p>
        ) : (
          <div className={`mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 ${isVehicle ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {visibleRows.map((row) => {
              const image = row.imageUrl || row.photos?.[0];
              const area = areaNames(row.areaIds);
              const details = row.descriptionBn || row.summaryBn || tagLabels(row.tags.filter((tag) => !isVehicle || tag !== config.kind)).join(' · ');
              const Icon = isVehicle ? Car : Wrench;
              return (
              <article key={row.id} className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-brand-100 bg-white">
                <Link href={`/service-listings/${categoryKey}/${row.slug}`} className="block">
                  {image ? (
                    <div className="aspect-[16/10] max-h-40 overflow-hidden bg-mist-100 sm:max-h-48">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image} alt={row.titleBn} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                    </div>
                  ) : null}
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate rounded-full bg-brand-50 px-2 py-1 text-[10px] font-bold text-brand-800 sm:text-[11px]">{config.label}</span>
                      {!image && (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700" aria-hidden="true">
                          <Icon className="h-4 w-4" />
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 line-clamp-2 text-base font-extrabold leading-snug text-ink-900 sm:text-lg">{row.titleBn}</h2>
                    {row.modelNameBn && <p className="mt-1 line-clamp-1 text-sm font-semibold text-ink-700">মডেল: {row.modelNameBn}</p>}
                    {row.driverNameBn && row.driverNameBn !== row.titleBn && <p className="mt-1 line-clamp-1 text-sm text-ink-600">চালক: {row.driverNameBn}</p>}
                    {details && <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-ink-600">{details}</p>}
                    {(area || row.addressBn) && (
                      <p className="mt-2 flex flex-wrap gap-x-2 text-xs font-medium text-ink-500">
                        {area && <span>{area}</span>}
                        {row.addressBn && <span>{row.addressBn}</span>}
                      </p>
                    )}
                  </div>
                </Link>
                <div className="mt-auto border-t border-brand-50 p-2.5 sm:p-3">
                  <PublicServiceListingContact category={config.db as ServiceCategory} slug={row.slug} listingId={row.id} vehicleKind={config.kind as VehicleKind | undefined} />
                </div>
              </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
