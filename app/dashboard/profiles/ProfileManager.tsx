'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
  CircleAlert,
  Briefcase,
  Car,
  Check,
  GraduationCap,
  Home,
  Heart,
  Pencil,
  Plus,
  RefreshCw,
  School,
  ShoppingBag,
  ShieldCheck,
  Wifi,
  Wrench,
  Eye,
  MessageCircle,
  PhoneCall,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import {
  fetchMyContentEngagement,
  fetchMyProfileViewCounts,
  fetchMyServiceListings,
} from '@/lib/catalog-service';
import { updateOwnBloodDonorAvailability } from '@/lib/blood-donor-service';
import { DonorAvatar } from '@/components/blood-donor/DonorCard';
import { ListingMedia } from '@/components/catalog/CatalogCards';
import { getAreaById } from '@/lib/locations';
import {
  areaNames,
  bnTakaRange,
  COACHING_CATEGORIES,
  customerServiceCategoryForListing,
  SERVICE_LISTING_STATUS_META,
  tagLabels,
  toBn,
  type ServiceListing,
} from '@/lib/catalog-types';
import { DONOR_STATUS_META } from '@/lib/blood-donor-types';
import { TUTOR_STATUS_META } from '@/lib/home-tutor-types';
import { LIGHT_FOCUS } from '@/components/about/AboutSectionBits';
import { cn } from '@/lib/utils';
import {
  SECONDARY_BUTTON,
  StatusBadge,
  statusTone,
} from '@/components/account/ProfileUI';

interface ProfileCard {
  key:
    | 'tolet' | 'tutor' | 'donor'
    | 'vehicle_services' | 'repair_services'
    | 'buy_sell' | 'job' | 'coaching' | 'wifi';
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}

function firstError(reason: unknown, fallback: string) {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

export default function ProfileManager({ embedded = false }: { embedded?: boolean }) {
  const { toletProfile, homeTutorProfile, bloodDonorProfile } = useAuth();
  const [serviceListings, setServiceListings] = useState<ServiceListing[]>([]);
  const [profileViews, setProfileViews] = useState<Record<string, number>>({});
  const [profileEngagement, setProfileEngagement] = useState<Record<string, {
    views: number;
    callClicks: number;
    whatsappClicks: number;
  }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState('');
  const [donorAvailabilityOverride, setDonorAvailabilityOverride] = useState<{
    profileId: string;
    isAvailable: boolean;
  } | null>(null);
  const [donorAvailabilityBusy, setDonorAvailabilityBusy] = useState(false);
  const donorAvailable = bloodDonorProfile
    ? donorAvailabilityOverride?.profileId === bloodDonorProfile.id
      ? donorAvailabilityOverride.isAvailable
      : bloodDonorProfile.isAvailable
    : false;

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [rows, views, engagement] = await Promise.all([
          fetchMyServiceListings(true),
          fetchMyProfileViewCounts(),
          fetchMyContentEngagement(),
        ]);
        if (active) {
          setServiceListings(rows);
          setProfileViews(views);
          setProfileEngagement(engagement.profiles);
        }
      } catch (cause) {
        if (active) {
          setServiceListings([]);
          setError(firstError(cause, 'ওয়াইফাই ও কোচিং প্রোফাইল লোড করা যায়নি।'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const entries: ProfileCard[] = [
    {
      key: 'tolet',
      href: '/profile/tolet/new',
      icon: Home,
      title: 'বাসা ভাড়া',
      description: 'ফ্ল্যাট, রুম, সাবলেট বা সিট ভাড়ার বিজ্ঞাপন তৈরি করুন।',
    },
    {
      key: 'tutor',
      href: '/profile/home-tutor/setup',
      icon: GraduationCap,
      title: 'গৃহশিক্ষক',
      description: 'শিক্ষক প্রোফাইল তৈরি করে শিক্ষার্থী ও অভিভাবকদের কাছে পৌঁছান।',
    },
    {
      key: 'donor',
      href: '/profile/blood-donor/setup',
      icon: Heart,
      title: 'রক্তদাতা',
      description: 'রক্তের গ্রুপ ও এলাকা দিয়ে রক্তদাতা তথ্য তৈরি করুন।',
    },
    {
      key: 'vehicle_services',
      href: '/dashboard/service-listings/new?group=vehicle',
      icon: Car,
      title: 'গাড়ি, অটো ও CNG',
      description: 'একটি ফর্মে যানবাহনের ধরন বেছে নিয়ে পোস্ট করুন।',
    },
    {
      key: 'repair_services',
      href: '/dashboard/service-listings/new?group=service',
      icon: Wrench,
      title: 'মেরামত ও বাসা বদল',
      description: 'পেশা বেছে নিয়ে নাম, নম্বর ও সেবার বিবরণ দিন।',
    },
    {
      key: 'buy_sell',
      href: '/buy-sell/create',
      icon: ShoppingBag,
      title: 'কেনাবেচা',
      description: 'পুরনো বা নতুন পণ্যের বিজ্ঞাপন তৈরি করুন।',
    },
    {
      key: 'job',
      href: '/jobs/create',
      icon: Briefcase,
      title: 'চাকরি',
      description: 'কর্মসংস্থানের বিজ্ঞাপন ও নিয়োগ তথ্য দিন।',
    },
    {
      key: 'coaching',
      href: '/dashboard/coaching/new',
      icon: School,
      title: 'কোচিং',
      description: 'কোচিং সেন্টার, ক্লাস, বিষয় ও ভর্তি তথ্য যোগ করুন।',
    },
    {
      key: 'wifi',
      href: '/dashboard/wifi/new',
      icon: Wifi,
      title: 'WiFi',
      description: 'ইন্টারনেট প্যাকেজ, গতি, সেবা এলাকা ও যোগাযোগের তথ্য দিন।',
    },
  ];

  const statuses: string[] = (
    [
      bloodDonorProfile?.status,
      homeTutorProfile?.status,
      ...serviceListings.map((listing) => listing.status ?? 'draft'),
    ] as (string | undefined)[]
  ).filter((status): status is string => Boolean(status));

  const sortedServiceListings = [...serviceListings].sort(
    (a, b) =>
      new Date(b.updatedAt || b.createdAt).getTime() -
      new Date(a.updatedAt || a.createdAt).getTime()
  );
  const hasSavedProfile = (key: ProfileCard['key']) => {
    if (key === 'tolet') return Boolean(toletProfile);
    if (key === 'tutor') return Boolean(homeTutorProfile);
    if (key === 'donor') return Boolean(bloodDonorProfile);
    if (key === 'wifi' || key === 'coaching') {
      return serviceListings.some((listing) => listing.category === key);
    }
    return false;
  };
  const visibleEntries = embedded ? entries.filter((entry) => hasSavedProfile(entry.key)) : entries;

  const totalProfiles =
    (toletProfile ? 1 : 0) + (homeTutorProfile ? 1 : 0) + (bloodDonorProfile ? 1 : 0) + serviceListings.length;
  const publishedProfiles = statuses.filter((status) => status === 'approved').length;
  const pendingProfiles = statuses.filter(
    (status) => status === 'pending_approval' || status === 'pending'
  ).length;
  const draftProfiles = statuses.filter((status) => status === 'draft').length;
  const needsEditProfiles = statuses.filter((status) => status === 'rejected').length;
  const countsUnknown = loading || Boolean(error);

  const reload = () => setReloadKey((key) => key + 1);

  const toggleDonorAvailability = async () => {
    if (!bloodDonorProfile || donorAvailabilityBusy) return;
    const nextAvailability = !donorAvailable;
    setDonorAvailabilityBusy(true);
    setActionError('');
    try {
      const result = await updateOwnBloodDonorAvailability(bloodDonorProfile.id, nextAvailability);
      if (!result.success) {
        setActionError(result.error || 'রক্তদানের প্রস্তুতির অবস্থা হালনাগাদ ব্যর্থ হয়েছে।');
        return;
      }
      setDonorAvailabilityOverride({
        profileId: bloodDonorProfile.id,
        isAvailable: nextAvailability,
      });
    } catch (cause) {
      setActionError(firstError(cause, 'রক্তদানের প্রস্তুতির অবস্থা হালনাগাদ ব্যর্থ হয়েছে।'));
    } finally {
      setDonorAvailabilityBusy(false);
    }
  };

  if (embedded && !loading && visibleEntries.length === 0 && !error) return null;

  if (embedded) {
    const compactProfile = (
      input: {
        key: string;
        title: string;
        image?: string | null;
        detail: string;
        status: string;
        tone: ReturnType<typeof statusTone>;
        views?: number;
        callClicks?: number;
        whatsappClicks?: number;
        editHref: string;
        viewHref?: string;
      }
    ) => (
      <li key={input.key} className="flex min-w-0 items-center gap-3 px-2 py-3">
        <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-ink-900/[0.06] bg-mist-50">
          <ListingMedia src={input.image ?? undefined} alt={input.title} label={input.title} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge label={input.status} tone={input.tone} />
            <span className="text-[10.5px] text-ink-500">{input.detail}</span>
          </span>
          <span className="mt-1 block break-words text-[12px] font-semibold text-ink-900">{input.title}</span>
          <span className="mt-1 flex flex-wrap gap-x-3 text-[10.5px] text-ink-500">
            {typeof input.views === 'number' && (
              <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" aria-hidden="true" />{toBn(input.views)} ভিউ</span>
            )}
            {typeof input.callClicks === 'number' && (
              <span className="inline-flex items-center gap-1"><PhoneCall className="h-3 w-3" aria-hidden="true" />{toBn(input.callClicks)} কল</span>
            )}
            {typeof input.whatsappClicks === 'number' && (
              <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" aria-hidden="true" />{toBn(input.whatsappClicks)} WhatsApp</span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-col gap-1 sm:flex-row">
          {input.viewHref && (
            <Link href={input.viewHref} aria-label={`${input.title} দেখুন`} title="দেখুন" className={cn('inline-flex min-h-8 items-center justify-center gap-1 rounded-md border border-ink-900/10 px-2 text-[10px] font-semibold text-ink-600 hover:bg-white', LIGHT_FOCUS)}>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only sm:not-sr-only">দেখুন</span>
            </Link>
          )}
          <Link href={input.editHref} aria-label={`${input.title} সম্পাদনা`} title="সম্পাদনা" className={cn('inline-flex min-h-8 items-center justify-center gap-1 rounded-md border border-ink-900/10 px-2 text-[10px] font-semibold text-ink-600 hover:bg-white', LIGHT_FOCUS)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only sm:not-sr-only">সম্পাদনা</span>
          </Link>
        </span>
      </li>
    );

    return (
      <section aria-label="আপনার সেবা প্রোফাইল" className="min-w-0">
        <p className="border-t border-ink-900/[0.06] px-2 pt-3 text-[10px] font-semibold text-ink-400">
          আপনার সেবা প্রোফাইল
        </p>
        {error && <p role="status" className="mt-2 text-[11px] text-amber-800">{error}</p>}
        {loading ? (
          <div className="space-y-2 py-2" aria-label="সেবা প্রোফাইল লোড হচ্ছে">
            {[0, 1].map((item) => (
              <div key={item} className="h-16 animate-pulse rounded-lg bg-mist-100" />
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-ink-900/[0.05]">
            {toletProfile && compactProfile({
              key: 'tolet-profile',
              title: toletProfile.ownerName,
              detail: getAreaById(toletProfile.primaryAreaId)?.nameBn ?? toletProfile.primaryAreaId,
              status: toletProfile.status ?? 'প্রোফাইল',
              tone: statusTone(toletProfile.status ?? 'draft'),
              editHref: '/profile/tolet/setup',
            })}
            {homeTutorProfile && compactProfile({
              key: 'tutor-profile',
              title: homeTutorProfile.fullName,
              image: homeTutorProfile.profilePhotoUrl,
              detail: 'গৃহশিক্ষক',
              status: TUTOR_STATUS_META[homeTutorProfile.status].labelBn,
              tone: statusTone(homeTutorProfile.status),
              views: profileViews[homeTutorProfile.id],
              callClicks: profileEngagement[homeTutorProfile.id]?.callClicks,
              whatsappClicks: profileEngagement[homeTutorProfile.id]?.whatsappClicks,
              editHref: '/profile/home-tutor/edit',
              viewHref: homeTutorProfile.status === 'approved' ? `/home-tutor/${homeTutorProfile.id}` : undefined,
            })}
            {bloodDonorProfile && compactProfile({
              key: 'donor-profile',
              title: bloodDonorProfile.fullName,
              image: bloodDonorProfile.profilePhotoUrl,
              detail: `${bloodDonorProfile.bloodGroup} · ${getAreaById(bloodDonorProfile.areaId)?.nameBn ?? bloodDonorProfile.areaId}`,
              status: DONOR_STATUS_META[bloodDonorProfile.status].labelBn,
              tone: statusTone(bloodDonorProfile.status),
              views: profileEngagement[bloodDonorProfile.id]?.views ?? profileViews[bloodDonorProfile.id],
              callClicks: profileEngagement[bloodDonorProfile.id]?.callClicks,
              whatsappClicks: profileEngagement[bloodDonorProfile.id]?.whatsappClicks,
              editHref: '/profile/blood-donor/edit',
              viewHref: bloodDonorProfile.status === 'approved' ? `/blood-donor/${bloodDonorProfile.id}` : undefined,
            })}
            {sortedServiceListings.map((listing) => compactProfile({
              key: `service-${listing.id}`,
              title: listing.titleBn,
              image: listing.imageUrl || listing.logoUrl,
              detail: listing.subtitleBn || (listing.category === 'wifi' ? 'WiFi সেবা' : listing.category === 'coaching' ? 'কোচিং সেবা' : listing.category),
              status: SERVICE_LISTING_STATUS_META[listing.status ?? 'draft'].labelBn,
              tone: statusTone(listing.status ?? 'draft'),
              views: profileEngagement[listing.slug]?.views,
              callClicks: profileEngagement[listing.slug]?.callClicks,
              whatsappClicks: profileEngagement[listing.slug]?.whatsappClicks,
              editHref: listing.category === 'coaching' || listing.category === 'wifi'
                ? `/dashboard/${listing.category}/${listing.id}/edit`
                : `/dashboard/service-listings/${listing.id}/edit`,
              viewHref: listing.status === 'approved'
                ? listing.category === 'wifi'
                  ? `/wifi/${listing.slug}`
                  : listing.category === 'coaching'
                    ? `/coaching/${listing.slug}`
                    : `/service-listings/${customerServiceCategoryForListing(listing.category, listing.tags)}/${listing.slug}`
                : undefined,
            }))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <header className="relative overflow-hidden rounded-[1.6rem] bg-[#173b4b] px-5 py-6 text-white shadow-[0_14px_38px_rgba(16,45,58,0.16)] sm:px-7 sm:py-8">
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white">
            <Check className="h-3 w-3" aria-hidden="true" />
            আপনার এলাকার সেবাগুলো, এক জায়গায়
          </span>
          <h1 className="mt-3 text-[24px] font-extrabold leading-tight tracking-tight text-white sm:text-[30px]">
            কী সেবা দিতে চান?
          </h1>
          <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-white sm:text-sm">
            বাসা ভাড়া, গৃহশিক্ষক, যানবাহন ও সেবার পোস্ট সহজে তৈরি করুন।
          </p>
        </div>
      </header>

      {/* Real, compact summary — unknown values stay unknown instead of showing 0. */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-ink-900/[0.07] bg-white p-2.5 shadow-[0_2px_10px_rgba(16,24,20,0.03)] sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2 sm:px-5 sm:py-3">
        <SummaryValue label="মোট প্রোফাইল" value={countsUnknown ? '—' : toBn(totalProfiles)} />
        <Divider />
        <SummaryValue label="প্রকাশিত" value={countsUnknown ? '—' : toBn(publishedProfiles)} dot="bg-emerald-500" />
        <Divider />
        <SummaryValue label="পর্যালোচনাধীন" value={countsUnknown ? '—' : toBn(pendingProfiles)} dot="bg-amber-500" />
        <Divider />
        <SummaryValue label="খসড়া" value={countsUnknown ? '—' : toBn(draftProfiles)} dot="bg-slate-400" />
        {!countsUnknown && needsEditProfiles > 0 && (
          <>
            <Divider />
            <SummaryValue label="সংশোধন" value={toBn(needsEditProfiles)} dot="bg-rose-500" />
          </>
        )}
      </div>

      {error && (
        <div
          role="status"
          className="flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p className="text-[12px] leading-relaxed text-amber-900">
              সেবা পোস্টের অবস্থা লোড করা যায়নি। বাসা ভাড়া ও রক্তদাতা প্রোফাইল ঠিক আছে।
            </p>
          </div>
          <button type="button" onClick={reload} className={cn(SECONDARY_BUTTON, 'shrink-0 border-amber-200 text-amber-900 hover:bg-amber-50')}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            আবার চেষ্টা করুন
          </button>
        </div>
      )}
      {actionError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] leading-relaxed text-rose-800">
          {actionError}
        </p>
      )}

      {loading ? (
        <ProfileCardsSkeleton />
      ) : (
        <section aria-labelledby="profile-options-heading">
          <h2 id="profile-options-heading" className="sr-only">পোস্টের বিভাগসমূহ</h2>
          <ul className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-3 sm:gap-4">
            {visibleEntries.map((card) => {
              const Icon = card.icon;
              const tolet = card.key === 'tolet' ? toletProfile : null;
              const donor = card.key === 'donor' ? bloodDonorProfile : null;
              const tutor = card.key === 'tutor' ? homeTutorProfile : null;
              const serviceRows = card.key === 'wifi' || card.key === 'coaching'
                ? sortedServiceListings.filter((listing) => listing.category === card.key)
                : [];
              const latestListing = serviceRows[0];
              const hasProfile = Boolean(tolet || donor || tutor || latestListing);
              const latestStatus = donor
                ? { label: DONOR_STATUS_META[donor.status].labelBn, tone: statusTone(donor.status) }
                : tutor
                  ? { label: TUTOR_STATUS_META[tutor.status].labelBn, tone: statusTone(tutor.status) }
                : latestListing
                  ? {
                      label: SERVICE_LISTING_STATUS_META[latestListing.status ?? 'draft'].labelBn,
                      tone: statusTone(latestListing.status ?? 'draft'),
                    }
                  : null;
              const profileName = tolet?.ownerName ?? tutor?.fullName ?? donor?.fullName ?? latestListing?.titleBn;
              const profileDetail = tolet
                ? getAreaById(tolet.primaryAreaId)?.nameBn ?? tolet.primaryAreaId
                : tutor
                  ? tutor.preferredSubjects.slice(0, 2).join(' · ') || tutor.institution
                : donor
                  ? `${donor.bloodGroup} · ${getAreaById(donor.areaId)?.nameBn ?? donor.areaId}`
                  : latestListing
                    ? latestListing.category === 'coaching'
                      ? COACHING_CATEGORIES.find((item) => item.id === latestListing.coachingCategory)?.labelBn ?? 'কোচিং সেন্টার'
                      : 'ইন্টারনেট সেবা'
                    : '';
              const editHref = tolet
                ? '/profile/tolet/setup'
                : tutor
                  ? '/profile/home-tutor/edit'
                : donor
                  ? '/profile/blood-donor/setup'
                  : latestListing
                    ? `/dashboard/${latestListing.category}/${latestListing.id}/edit`
                    : card.href;
              const displayTitle = donor
                ? 'রক্তদাতা প্রোফাইল'
                : tutor
                  ? 'গৃহশিক্ষক প্রোফাইল'
                : latestListing
                  ? card.title.replace(' অ্যাকাউন্ট খুলুন', ' অ্যাকাউন্ট')
                  : card.title;
              const priorityTone = card.key === 'tolet'
                ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white'
                : card.key === 'tutor'
                  ? 'border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white'
                  : card.key === 'donor'
                  ? 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-white'
                  : 'border-ink-900/[0.08] bg-white';
              const iconTone = card.key === 'tolet'
                ? 'bg-emerald-700 text-white'
                : card.key === 'tutor'
                  ? 'bg-sky-700 text-white'
                  : card.key === 'donor'
                  ? 'bg-rose-700 text-white'
                  : 'bg-mist-50 text-brand-700';

              return (
                <li key={card.key} className="min-w-0">
                  <article className={cn(
                  'relative isolate flex min-h-[132px] min-w-0 flex-col overflow-hidden rounded-2xl border p-4 shadow-[0_3px_14px_rgba(16,24,20,0.045)] transition-shadow hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(16,24,20,0.09)] sm:min-h-[180px] sm:p-5',
                  priorityTone
                  )}>
                  <Link
                    href={hasProfile ? editHref : card.href}
                    aria-label={hasProfile ? `${profileName ?? card.title} প্রোফাইল খুলুন` : `${card.title} পোস্ট তৈরি করুন`}
                    className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 sm:hidden"
                  />
                  <div className="relative z-10 flex items-start gap-3 pointer-events-none sm:hidden">
                      <span className={cn(
                      'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm',
                      iconTone
                      )}>
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                        <h3 className="truncate text-[15px] font-extrabold tracking-tight text-ink-900">{card.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-500">{card.description}</p>
                        {latestStatus && (
                        <span className="mt-2 inline-flex rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-ink-600 ring-1 ring-ink-900/[0.06]">{latestStatus.label}</span>
                        )}
                      </div>
                    </div>
                  {(tolet || tutor || donor) && profileName && (
                    <div className="relative z-10 mt-3 flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/80 bg-white/75 px-3 py-2 pointer-events-none sm:hidden">
                      <div className="min-w-0">
                        <p className="text-[9px] font-semibold text-ink-400">আপনার প্রোফাইল</p>
                        <p className="truncate text-[11.5px] font-bold text-ink-800">{profileName}</p>
                        {profileDetail && <p className="truncate text-[10px] text-ink-500">{profileDetail}</p>}
                      </div>
                      <Link href={editHref} aria-label={`${profileName} প্রোফাইল এডিট`} className={cn('pointer-events-auto relative z-20 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-ink-900/10 bg-white px-2.5 text-[10.5px] font-bold text-ink-800 hover:bg-mist-50', LIGHT_FOCUS)}>
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        এডিট
                      </Link>
                    </div>
                  )}
                  {serviceRows.length > 0 && (
                    <div className="relative z-10 mt-3 flex flex-col space-y-2 sm:hidden">
                      {serviceRows.map((listing) => {
                        const serviceName = listing.titleBn;
                        const serviceDetail = listing.category === 'coaching'
                          ? COACHING_CATEGORIES.find((item) => item.id === listing.coachingCategory)?.labelBn ?? 'কোচিং সেন্টার'
                          : 'ইন্টারনেট সেবা';
                        return (
                          <div key={listing.id} className="relative isolate flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/80 bg-white/75 px-3 py-2">
                            <Link
                              href={`/dashboard/${listing.category}/${listing.id}/edit`}
                              aria-label={`${serviceName} প্রোফাইল খুলুন`}
                              className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                            />
                            <div className="relative z-10 min-w-0 pointer-events-none">
                              <p className="text-[9px] font-semibold text-ink-400">আপনার প্রোফাইল</p>
                              <p className="truncate text-[11.5px] font-bold text-ink-800">{serviceName}</p>
                              <p className="truncate text-[10px] text-ink-500">
                                {serviceDetail} · {SERVICE_LISTING_STATUS_META[listing.status ?? 'draft'].labelBn}
                              </p>
                            </div>
                            <Link
                              href={`/dashboard/${listing.category}/${listing.id}/edit`}
                              aria-label={`${serviceName} প্রোফাইল এডিট`}
                              className={cn('pointer-events-auto relative z-20 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-ink-900/10 bg-white px-2.5 text-[10.5px] font-bold text-ink-800 hover:bg-mist-50', LIGHT_FOCUS)}
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              এডিট
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  )}
                    {!hasProfile && (
                      <div className="hidden sm:block">
                        <div className="flex items-start justify-between gap-3">
                        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm', iconTone)}>
                            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                          </span>
                        </div>
                        <h3 className="mt-3 text-[16px] font-extrabold text-ink-900">{card.title}</h3>
                        <p className="mt-1 text-[12px] leading-relaxed text-ink-500">{card.description}</p>
                      </div>
                    )}
                    {hasProfile && (
                      <div className="hidden sm:block">
                        <div className="flex items-start justify-between gap-3">
                          <span className={cn('flex h-11 w-11 items-center justify-center rounded-2xl shadow-sm', iconTone)}>
                            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                          </span>
                          {latestStatus && <StatusBadge label={latestStatus.label} tone={latestStatus.tone} />}
                        </div>
                        <h3 className="mt-3 break-words text-[16px] font-extrabold text-ink-900">{displayTitle}</h3>
                        <p className="mt-1 text-[12px] leading-relaxed text-ink-500">{card.description}</p>
                      </div>
                    )}

                    {profileName && (
                      <div className="mt-3 hidden rounded-xl border border-white/90 bg-white/75 p-3 sm:block">
                        <p className="text-[10px] font-semibold text-ink-400">আপনার প্রোফাইল</p>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-[13px] font-bold text-ink-900">{profileName}</p>
                          <Link href={editHref} aria-label={`${profileName} প্রোফাইল এডিট`} className={cn('inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-ink-900/10 bg-white px-2.5 text-[11px] font-bold text-ink-800 hover:bg-mist-50', LIGHT_FOCUS)}>
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            এডিট
                          </Link>
                        </div>
                        {profileDetail && <p className="mt-1 text-[11px] text-ink-500">{profileDetail}</p>}
                      </div>
                    )}

                    {donor && (
                      <div className="mt-3 hidden rounded-lg border border-ink-900/[0.06] bg-mist-50/50 p-3 sm:block">
                        <div className="flex items-center gap-3">
                          <DonorAvatar donor={donor} className="h-12 w-12 text-base" />
                          <div className="min-w-0">
                            <p className="break-words text-[13px] font-bold text-ink-900">{donor.fullName}</p>
                            <p className="mt-0.5 text-[11.5px] text-ink-500">
                              {donor.bloodGroup} · {getAreaById(donor.areaId)?.nameBn ?? donor.areaId}
                            </p>
                          </div>
                        </div>
                        <p className="mt-2 text-[11.5px] text-ink-600">
                          {donorAvailable ? 'রক্তদানে প্রস্তুত' : 'বর্তমানে রক্তদানে বিরতিতে'}
                        </p>
                        <button
                          type="button"
                          onClick={() => void toggleDonorAvailability()}
                          disabled={donorAvailabilityBusy}
                          aria-pressed={donorAvailable}
                          className={cn(
                            'mt-2 inline-flex min-h-9 items-center rounded-lg border px-3 text-[11.5px] font-bold shadow-sm transition-colors disabled:cursor-wait disabled:opacity-60',
                            donorAvailable
                              ? 'border-[#14532d] bg-[#14532d] text-white hover:bg-[#166534]'
                              : 'border-[#991b1b] bg-[#991b1b] text-white hover:bg-[#7f1d1d]'
                          )}
                        >
                          {donorAvailabilityBusy
                            ? 'হালনাগাদ হচ্ছে…'
                            : donorAvailable
                              ? 'রক্তদানে প্রস্তুত নই'
                              : 'রক্তদানে প্রস্তুত'}
                        </button>
                      </div>
                    )}

                    {serviceRows.map((listing) => {
                      const status = listing.status ?? 'draft';
                      const profileImage = listing.imageUrl || listing.logoUrl;
                      const categoryLabel = COACHING_CATEGORIES.find(
                        (item) => item.id === listing.coachingCategory
                      )?.labelBn;
                      const price = listing.category === 'wifi'
                        ? bnTakaRange(listing.priceMin, listing.priceMax)
                        : bnTakaRange(listing.monthlyFeeMin, listing.monthlyFeeMax);
                      return (
                        <div key={listing.id} className="mt-3 hidden rounded-lg border border-ink-900/[0.06] bg-mist-50/50 p-3 sm:block">
                          <div className="flex items-center gap-3">
                            <div
                              role={profileImage ? 'img' : undefined}
                              aria-label={profileImage ? listing.titleBn : undefined}
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-ink-900/[0.06] bg-white bg-cover bg-center text-ink-500"
                              style={profileImage ? { backgroundImage: `url(${JSON.stringify(profileImage)})` } : undefined}
                            >
                              {!profileImage && <Icon className="h-5 w-5" aria-hidden="true" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-[13px] font-bold text-ink-900">{listing.titleBn}</p>
                              <p className="mt-0.5 text-[11.5px] text-ink-500">
                                {listing.category === 'coaching' ? categoryLabel || 'কোচিং সেন্টার' : 'ইন্টারনেট সেবা'}
                                {price ? ` · ${price}${listing.category === 'coaching' ? '/মাস' : ''}` : ''}
                              </p>
                            </div>
                            <StatusBadge label={SERVICE_LISTING_STATUS_META[status].labelBn} tone={statusTone(status)} />
                          </div>
                          {listing.subtitleBn && (
                            <p className="mt-2 text-[11.5px] leading-relaxed text-ink-600">{listing.subtitleBn}</p>
                          )}
                          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-600">
                            এলাকা: {areaNames(listing.areaIds) || 'উল্লেখ নেই'}
                          </p>
                          {listing.addressBn && (
                            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">ঠিকানা: {listing.addressBn}</p>
                          )}
                          {listing.contactPhonePublic && (
                            <p className="mt-1 text-[11.5px] text-ink-600">যোগাযোগ: {listing.contactPhonePublic}</p>
                          )}
                          {listing.tags.length > 0 && (
                            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">
                              {listing.category === 'coaching' ? 'বিষয় / ক্লাস' : 'সুবিধা'}: {tagLabels(listing.tags).join(' · ')}
                            </p>
                          )}
                          {listing.admissionInfoBn && (
                            <p className="mt-1 text-[11.5px] leading-relaxed text-ink-600">ভর্তি তথ্য: {listing.admissionInfoBn}</p>
                          )}
                          {listing.descriptionBn && (
                            <p className="mt-1 line-clamp-3 text-[11.5px] leading-relaxed text-ink-600">{listing.descriptionBn}</p>
                          )}
                        </div>
                      );
                    })}

                    {!embedded && (
                      <div className="mt-auto hidden pt-4 sm:block">
                        <Link
                          href={card.href}
                          className={cn(
                            'inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-[13px] font-bold text-white transition-colors hover:bg-brand-800',
                            LIGHT_FOCUS
                          )}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          নতুন পোস্ট
                        </Link>
                      </div>
                    )}
                    {!hasProfile && error && (card.key === 'wifi' || card.key === 'coaching') && (
                      <p role="status" className="mt-3 text-[11.5px] text-amber-800">
                        আগে প্রোফাইলের অবস্থা লোড করুন; এরপর নতুন অ্যাকাউন্ট খোলা যাবে।
                      </p>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}


    </div>
  );
}

function SummaryValue({
  label,
  value,
  dot,
}: {
  label: string;
  value: string;
  dot?: string;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      {dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dot)} aria-hidden="true" />}
      <span className="text-[15px] font-semibold leading-none text-ink-900">{value}</span>
      <span className="text-[11.5px] text-ink-500">{label}</span>
    </span>
  );
}

function Divider() {
  return <span aria-hidden="true" className="hidden h-3 w-px bg-ink-900/10 sm:block" />;
}

function ApprovalExplainer() {
  const steps = [
    {
      title: 'তথ্য জমা দিন',
      body: 'খসড়া সংরক্ষণ করুন বা পর্যালোচনার জন্য জমা দিন।',
    },
    {
      title: 'প্রশাসক যাচাই করেন',
      body: 'তথ্য ও যোগাযোগের নম্বর যাচাই করা হয়।',
    },
    {
      title: 'প্রকাশিত হয়',
      body: 'অনুমোদনের পর ডিরেক্টরিতে দেখা যায়; সংশোধন লাগলে কারণ দেখানো হয়।',
    },
  ];

  return (
    <section
      aria-labelledby="approval-heading"
      className="rounded-xl border border-ink-900/[0.07] bg-mist-50/60 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-ink-900/[0.06] bg-white text-ink-500">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="approval-heading" className="text-[13px] font-bold text-ink-900">
            অনুমোদন কীভাবে কাজ করে
          </h2>
          <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">
            প্রতিটি সেবা প্রোফাইল প্রকাশের আগে প্রশাসক যাচাই করেন। অবস্থা কার্ডেই দেখা যাবে।
          </p>
        </div>
      </div>

      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink-900/10 bg-white text-[11.5px] font-semibold text-ink-700">
              {toBn(index + 1)}
            </span>
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-ink-900">{step.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-500">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ProfileCardsSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-3 sm:gap-4" aria-busy="true" aria-label="সেবা প্রোফাইল লোড হচ্ছে">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="h-[132px] animate-pulse rounded-2xl bg-mist-100 sm:h-44" />
      ))}
    </div>
  );
}
