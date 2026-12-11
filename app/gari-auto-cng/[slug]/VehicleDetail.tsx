'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import DirectoryShell from '@/components/directory/DirectoryShell';
import { TileCard } from '@/components/catalog/CatalogCards';
import { DetailSkeleton, CatalogDetailMissing } from '@/components/catalog/CatalogDetailView';
import ProviderContactActions from '@/components/contact/ProviderContactActions';
import {
  VehicleGallery,
  VehiclePricing,
  VehicleSpecGrid,
  vehicleKindOf,
} from './VehicleParts';
import { fetchServiceListingBySlug, fetchServiceListings } from '@/lib/catalog-service';
import type { ServiceListing } from '@/lib/catalog-types';
import { areaNames, bnTaka, bnTakaDecimal, CATEGORY_UI, tagLabels, toBn } from '@/lib/catalog-types';
import { LIGHT_FOCUS } from '@/components/about/AboutSectionBits';

const ui = CATEGORY_UI.vehicle;

export default function VehicleDetail({ slug }: { slug: string }) {
  const [listing, setListing] = useState<ServiceListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [suggestions, setSuggestions] = useState<ServiceListing[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(true);
  const [suggestionError, setSuggestionError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchServiceListingBySlug('vehicle', slug);
        if (active) setListing(data?.tags.some((tag) => tag === 'গাড়ি' || tag === 'অটো' || tag === 'CNG') ? data : null);
      } catch (cause) {
        if (active) {
          setListing(null);
          console.error('Vehicle detail could not be loaded.', cause);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await fetchServiceListings('vehicle');
        if (active) setSuggestions(rows.filter((row) => row.tags.includes('গাড়ি') && row.slug !== slug).slice(0, 3));
      } catch (cause) {
        if (active) {
          setSuggestionError(cause instanceof Error ? cause.message : 'অন্যান্য গাড়ির তালিকা লোড করা যায়নি।');
        }
      } finally {
        if (active) setSuggestionsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) return <DetailSkeleton />;
  if (!listing) return <CatalogDetailMissing ui={ui} />;

  const kind = vehicleKindOf(listing);

  // The subtitle is the thing that distinguishes one Axio from another on the
  // page: year, seats, and whether a driver comes with it.
  const subLine = [
    listing.modelNameBn,
    kind,
    listing.seatCount ? `${listing.seatCount} জনের গাড়ি` : null,
    listing.driverIncluded === true ? 'চালকসহ' : listing.driverIncluded === false ? 'সেলফ ড্রাইভ' : null,
    listing.driverNameBn,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <DirectoryShell
      title={listing.titleBn}
      // The body below renders the only <h1> on the page, beside the photo.
      hideHeading
      breadcrumbs={[
        { label: ui.title, href: ui.route },
        { label: listing.titleBn },
      ]}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* ---------------------------------------------------------------
            Main column: photo, then facts.
            --------------------------------------------------------------- */}
        <div className="lg:col-span-7 xl:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-mist-200 bg-white">
            <VehicleGallery listing={listing} />
          </div>

          {/* Title block. The H1 is the listing title verbatim — not the model
              plus the model again, which is what the old page did. */}
          <div className="mt-3 rounded-2xl border border-mist-200 bg-white p-4 sm:p-5">
            <h1 className="text-xl font-black leading-tight text-ink-900 sm:text-2xl">
              {listing.titleBn}
            </h1>
            {subLine && (
              <p className="mt-1 text-[13.5px] font-medium text-ink-600">{subLine}</p>
            )}
            {listing.publicCode && (
              <p className="mt-2 inline-flex rounded-md border border-brand-100 bg-mist-50 px-2 py-1 font-mono text-[10px] font-semibold tracking-wide text-ink-500">
                যানবাহন আইডি: {listing.publicCode}
              </p>
            )}
            {listing.summaryBn?.trim() && listing.summaryBn.trim() !== listing.descriptionBn?.trim() && (
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-700">
                {listing.summaryBn}
              </p>
            )}
            {listing.descriptionBn?.trim() && (
              <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-600">
                {listing.descriptionBn}
              </p>
            )}
          </div>

          <div className="mt-3">
            <VehicleSpecGrid listing={listing} />
          </div>
        </div>

        {/* ---------------------------------------------------------------
            Side column: price, then direct provider contact.
            --------------------------------------------------------------- */}
        <div className="lg:col-span-5 xl:col-span-4">
          <div className="space-y-3 lg:sticky lg:top-4">
            <VehiclePricing listing={listing} />

            <section className="rounded-2xl border border-brand-100 bg-white p-4">
              <h2 className="mb-3 text-sm font-extrabold text-ink-900">সেবাদাতার সাথে যোগাযোগ</h2>
              <ProviderContactActions providerType="vehicle" providerId={listing.id} />
            </section>
          </div>
        </div>
      </div>

      <VehicleSuggestions
        listings={suggestions}
        loading={suggestionsLoading}
        error={suggestionError}
      />

      <div className="mt-4 lg:hidden">
        <Link
          href="/gari-auto-cng"
          className={`inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-ink-500 ${LIGHT_FOCUS}`}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          সব গাড়ির তালিকায় ফিরে যান
        </Link>
      </div>
    </DirectoryShell>
  );
}

function VehicleSuggestions({
  listings,
  loading,
  error,
}: {
  listings: ServiceListing[];
  loading: boolean;
  error: string;
}) {
  if (error) {
    return <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>;
  }
  if (!loading && listings.length === 0) return null;

  return (
    <section className="mt-7" aria-labelledby="vehicle-suggestions-heading">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-600">আরও পছন্দ</p>
          <h2 id="vehicle-suggestions-heading" className="mt-0.5 text-lg font-black text-ink-900 sm:text-xl">
            অন্যান্য উপলভ্য গাড়ি
          </h2>
        </div>
        <Link href="/gari-auto-cng" className="shrink-0 text-xs font-bold text-brand-700 hover:text-brand-900">
          সব দেখুন
        </Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => <div key={item} className="aspect-[4/5] animate-pulse rounded-xl bg-mist-100" />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {listings.map((item) => (
            <div key={item.id} className="space-y-2">
              <TileCard
                href={`/gari-auto-cng/${item.slug}`}
                title={item.titleBn}
                subtitle={item.subtitleBn}
                imageUrl={item.imageUrl}
                publicCode={item.publicCode}
                priceLabel={
                  item.ratePerKm != null
                    ? bnTakaDecimal(item.ratePerKm)
                    : item.priceMin != null
                      ? bnTaka(item.priceMin)
                      : undefined
                }
                priceSuffix={item.ratePerKm != null ? '/কিমি' : item.priceNoteBn}
                areaLabel={areaNames(item.areaIds)}
                chips={[
                  item.seatCount ? `${toBn(item.seatCount)} সিট` : undefined,
                  ...tagLabels(item.tags).slice(0, 1),
                ]}
                mobileMinimal
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
