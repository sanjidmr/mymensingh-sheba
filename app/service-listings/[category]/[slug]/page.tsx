'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import PublicServiceListingContact from '@/components/catalog/PublicServiceListingContact';
import { fetchServiceListingBySlug } from '@/lib/catalog-service';
import { areaNames, type ServiceCategory, type ServiceListing, type VehicleKind } from '@/lib/catalog-types';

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

export default function ServiceListingDetails({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}) {
  const { category: categoryKey, slug } = use(params);
  const config = CATEGORY[categoryKey as keyof typeof CATEGORY];
  const [listing, setListing] = useState<ServiceListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const listingKey = `${categoryKey}:${slug}`;

  useEffect(() => {
    let active = true;
    if (!config) return () => { active = false; };
    void fetchServiceListingBySlug(config.db as ServiceCategory, slug, config.kind as VehicleKind | undefined)
      .then((row) => {
        if (active) {
          setListing(row);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setListing(null);
          setError(cause instanceof Error ? cause.message : 'তালিকাটি লোড করা যায়নি।');
        }
      })
      .finally(() => {
        if (active) {
          setLoadedKey(listingKey);
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [config, listingKey, retryCount, slug]);

  if (!config) return <main className="p-8 text-center">তালিকাটি পাওয়া যায়নি।</main>;
  const isVehicle = config.db === 'vehicle';
  if (loading || loadedKey !== listingKey) return <main className="p-8 text-center text-sm text-ink-500">তথ্য লোড হচ্ছে…</main>;
  if (error) {
    return (
      <main className="min-h-screen bg-mist-50">
        <Navbar />
        <section className="mx-auto max-w-4xl space-y-3 px-4 py-12 text-center">
          <p role="alert" className="text-sm text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => { setLoading(true); setRetryCount((count) => count + 1); }}
            className="min-h-11 rounded-lg bg-brand-700 px-4 text-sm font-bold text-white"
          >
            আবার চেষ্টা করুন
          </button>
        </section>
      </main>
    );
  }
  if (!listing) return <main className="p-8 text-center">তালিকাটি পাওয়া যায়নি বা প্রকাশিত নয়।</main>;
  const photos = listing.photos?.length ? listing.photos : [listing.imageUrl].filter(Boolean) as string[];
  const serviceArea = areaNames(listing.areaIds);
  return (
    <main className="min-h-screen bg-mist-50">
      <Navbar />
      <article className="mx-auto max-w-4xl space-y-4 px-3 py-6 sm:px-5">
        <Link href={`/service-listings/${categoryKey}`} className="text-sm font-bold text-brand-800 underline">← {config.label} তালিকায় ফিরুন</Link>
        <section className="overflow-hidden rounded-xl border border-brand-100 bg-white">
          {photos.length > 0 && (
            <div className={isVehicle ? 'grid grid-cols-1 gap-1 bg-ink-900 sm:grid-cols-2' : 'grid grid-cols-1 bg-ink-900'}>
              {photos.map((photo, index) => (
                <div key={`${photo}-${index}`} className="aspect-[16/10]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt={`${listing.titleBn} ছবি ${index + 1}`} className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          )}
          <div className="space-y-4 p-4 sm:p-6">
            <div>
              <h1 className="text-2xl font-black text-ink-900">{listing.titleBn}</h1>
              {listing.subtitleBn && <p className="mt-1 font-bold text-brand-800">{listing.subtitleBn}</p>}
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              {serviceArea && <div><dt className="text-xs font-semibold text-ink-500">সেবা এলাকা</dt><dd className="mt-1 text-sm font-bold text-ink-800">{serviceArea}</dd></div>}
              {listing.addressBn && <div><dt className="text-xs font-semibold text-ink-500">ঠিকানা / অবস্থান</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.addressBn}</dd></div>}
              {isVehicle && listing.operatorBn && <div><dt className="text-xs font-semibold text-ink-500">যোগাযোগ ব্যক্তি</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.operatorBn}</dd></div>}
              {isVehicle && listing.modelNameBn && <div><dt className="text-xs font-semibold text-ink-500">মডেল</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.modelNameBn}</dd></div>}
              {isVehicle && listing.driverNameBn && <div><dt className="text-xs font-semibold text-ink-500">ড্রাইভার</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.driverNameBn}</dd></div>}
              {isVehicle && listing.seatCount != null && <div><dt className="text-xs font-semibold text-ink-500">যাত্রী ধারণক্ষমতা</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.seatCount} জন</dd></div>}
              {isVehicle && listing.modelYear != null && <div><dt className="text-xs font-semibold text-ink-500">মডেল সাল</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.modelYear}</dd></div>}
              {isVehicle && listing.hasAc != null && <div><dt className="text-xs font-semibold text-ink-500">এসি</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.hasAc ? 'আছে' : 'নেই'}</dd></div>}
              {listing.destinationBn && <div><dt className="text-xs font-semibold text-ink-500">কভারেজ এলাকা</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.destinationBn}</dd></div>}
              {listing.experienceYears != null && <div><dt className="text-xs font-semibold text-ink-500">অভিজ্ঞতা</dt><dd className="mt-1 text-sm font-bold text-ink-800">{listing.experienceYears} বছর</dd></div>}
            </dl>
            {listing.descriptionBn && <p className="whitespace-pre-line text-sm leading-7 text-ink-700">{listing.descriptionBn}</p>}
            {listing.tags.length > 0 && <div className="flex flex-wrap gap-2">{listing.tags.filter((tag) => !isVehicle || tag !== config.kind).map((tag) => <span key={tag} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">{tag}</span>)}</div>}
            <PublicServiceListingContact key={`${categoryKey}:${listing.slug}`} category={config.db as ServiceCategory} slug={listing.slug} listingId={listing.id} vehicleKind={config.kind as VehicleKind | undefined} />
          </div>
        </section>
      </article>
    </main>
  );
}
