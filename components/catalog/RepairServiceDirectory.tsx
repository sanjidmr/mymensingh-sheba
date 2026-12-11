'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import PublicServiceListingContact from '@/components/catalog/PublicServiceListingContact';
import { ListingMedia } from '@/components/catalog/CatalogCards';
import { fetchServiceListings } from '@/lib/catalog-service';
import { areaNames, type ServiceListing } from '@/lib/catalog-types';

const REPAIR_CATEGORIES = [
  { key: 'ac_repair', label: 'AC মেরামত' },
  { key: 'fridge_repair', label: 'ফ্রিজ মেরামত' },
] as const;

type RepairListing = { category: (typeof REPAIR_CATEGORIES)[number]['key']; listing: ServiceListing };

export default function RepairServiceDirectory() {
  const [rows, setRows] = useState<RepairListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  return (
    <main className="min-h-screen bg-mist-50">
      <Navbar />
      <div className="mx-auto max-w-6xl px-3 py-6 sm:px-5">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-700">ময়মনসিংহ শেবা</p>
          <h1 className="mt-1 text-2xl font-black text-ink-900">AC ও ফ্রিজ মেরামত</h1>
          <p className="mt-1 text-sm text-ink-500">প্রকাশিত সেবাদাতার তথ্য দেখুন এবং সরাসরি যোগাযোগ করুন।</p>
          </div>
          <Link href="/dashboard/service-listings/new?group=service" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-700 px-4 text-sm font-bold text-white">আপনার সেবা পোস্ট করুন</Link>
        </header>

        {error && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {loading ? (
          <p className="py-12 text-center text-sm text-ink-500">তালিকা লোড হচ্ছে…</p>
        ) : rows.length === 0 ? (
          <p className="mt-4 rounded-xl border border-brand-100 bg-white p-8 text-center text-sm text-ink-500">এখনো কোনো প্রকাশিত মেরামত সেবার তালিকা নেই।</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {rows.map(({ category, listing }) => (
              <article key={listing.id} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm transition-shadow hover:shadow-md">
                <Link href={`/service-listings/${category}/${listing.slug}`} className="block">
                  {(listing.imageUrl || listing.photos?.[0]) && (
                    <div className="aspect-[16/9] max-h-48 overflow-hidden bg-mist-100 sm:max-h-56">
                      <ListingMedia src={listing.imageUrl || listing.photos?.[0]} alt={listing.titleBn} label={listing.titleBn} imgClassName="transition-transform duration-300 group-hover:scale-[1.02]" />
                    </div>
                  )}
                  <div className="p-4 sm:p-5">
                    <p className="inline-flex rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800">{REPAIR_CATEGORIES.find((item) => item.key === category)?.label}</p>
                    <h2 className="mt-2 line-clamp-2 text-base font-extrabold leading-snug text-ink-900 sm:text-lg">{listing.titleBn}</h2>
                    {listing.subtitleBn && <p className="mt-1 line-clamp-1 text-sm font-semibold text-ink-700">{listing.subtitleBn}</p>}
                    {(listing.descriptionBn || listing.summaryBn) && (
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-600">{listing.descriptionBn || listing.summaryBn}</p>
                    )}
                    {(areaNames(listing.areaIds) || listing.addressBn) && (
                      <p className="mt-2 line-clamp-1 text-xs text-ink-500">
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
