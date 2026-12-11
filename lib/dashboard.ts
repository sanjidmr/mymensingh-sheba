/**
 * Shared row model for the customer dashboard's post lists.
 *
 * The dashboard combines community posts, to-let listings, and service
 * profiles that live in different tables with different status vocabularies.
 * Normalising them into one row shape lets both dashboard pages sort, filter,
 * and render them through a single code path.
 *
 * Pure data helpers only: no Supabase, no React — safe to import anywhere.
 */
import { TOLET_PROPERTY_TYPE_INFO, TOLET_LISTING_STATUS_INFO, type ToletListing, type ToletListingStats } from './tolet-types';
import {
  COACHING_CATEGORIES,
  customerServiceCategoryForListing,
  SERVICE_LISTING_STATUS_META,
  tagLabel,
  type CommunityPost,
  type PostKind,
  type PostStatus,
  type ServiceListing,
} from './catalog-types';
import type { BloodDonorProfile, HomeTutorProfile } from './supabase/types';

/** Public route per post kind (kept here so both dashboard pages agree). */
export const POST_ROUTE: Record<PostKind, string> = {
  job: '/jobs',
  buy_sell: '/buy-sell',
};

/** Community post status → the three labels the dashboard promises users. */
const POST_STATUS_META: Record<PostStatus, { label: string; className: string }> = {
  pending: { label: 'অনুমোদনের অপেক্ষায়', className: 'bg-amber-100 text-amber-900' },
  approved: { label: 'অনুমোদিত', className: 'bg-brand-50 text-brand-800' },
  rejected: { label: 'বাতিল', className: 'bg-red-50 text-red-800' },
};

const POST_KIND_LABEL: Record<PostKind, string> = {
  job: 'চাকরি',
  buy_sell: 'কেনাবেচা',
};

const DHAKA_DATE_FORMATTER = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * The four filter buckets. A to-let `pending_review` is the same idea as a
 * community `pending`; drafts/archived/suspended rows belong to none of the
 * three moderation outcomes, so they surface under "সব" with their own label
 * rather than being silently folded into a bucket that would misreport them.
 */
export type StatusBucket = 'pending' | 'approved' | 'rejected' | 'other';

export interface DashboardRow {
  source: 'post' | 'tolet' | 'service_listing' | 'tutor' | 'donor' | 'draft';
  id: string;
  title: string;
  image?: string;
  /** চাকরি / কেনাবেচা / বাসা ভাড়া */
  typeLabel: string;
  /** Category facet (market type or property type). */
  categoryLabel?: string;
  /** ISO timestamp — for sorting and relative display. */
  date: string;
  statusLabel: string;
  statusClass: string;
  bucket: StatusBucket;
  statusFilter: string;
  categoryFilter: string;
  /** Present only when the moderator supplied one. */
  rejectionReason?: string;
  viewHref: string;
  /** Undefined when the source has nothing editable (e.g. an approved post). */
  editHref?: string;
  /** To-let rows are removed by archiving — RLS has no owner DELETE. */
  canArchive?: boolean;
  canRemove?: boolean;
  draftKind?: PostKind;
  post?: CommunityPost;
  listing?: ToletListing;
  serviceListing?: ServiceListing;
  analytics?: ToletListingStats;
  /** Real page views for a community post (keyed by slug); undefined when unknown. */
  postViews?: number;
}

function postRow(post: CommunityPost, postViews?: number): DashboardRow {
  const meta = POST_STATUS_META[post.status];
  const marketplaceStatus = post.kind === 'buy_sell' ? post.marketplaceStatus ?? 'available' : 'available';
  const isApprovedMarket = post.status === 'approved' && post.kind === 'buy_sell';
  const todayInDhaka = DHAKA_DATE_FORMATTER.format(new Date());
  const isExpiredJob =
    post.status === 'approved' && post.kind === 'job' && Boolean(post.deadline && post.deadline < todayInDhaka);
  return {
    source: 'post',
    id: post.id,
    title: post.titleBn,
    image: post.coverImageUrl,
    typeLabel: POST_KIND_LABEL[post.kind],
    categoryLabel: post.category ? tagLabel(post.category) : undefined,
    date: post.createdAt,
    statusLabel: isExpiredJob ? 'মেয়াদ শেষ' : isApprovedMarket
      ? marketplaceStatus === 'sold' ? 'বিক্রি হয়েছে'
        : marketplaceStatus === 'closed' ? 'বন্ধ' : 'প্রকাশিত'
      : meta.label,
    statusClass: isExpiredJob
      ? 'bg-slate-100 text-slate-700'
      : isApprovedMarket && marketplaceStatus === 'sold'
      ? 'bg-slate-100 text-slate-700'
      : isApprovedMarket && marketplaceStatus === 'closed'
        ? 'bg-mist-100 text-ink-600'
        : meta.className,
    bucket: post.status,
    statusFilter: isExpiredJob ? 'expired' : isApprovedMarket && marketplaceStatus !== 'available'
      ? marketplaceStatus
      : post.status === 'approved' ? 'published' : post.status,
    categoryFilter: post.kind,
    rejectionReason: post.rejectionReason,
    canRemove: true,
    // The detail page lets an author read their own pending/rejected post
    // through `fetchPostForViewer`, so this link is valid for every status.
    viewHref: `${POST_ROUTE[post.kind]}/${post.slug}`,
    // Approved posts are frozen: `fetchMyPostForEdit` refuses them, so offering
    // an edit button would only lead to a "not found" page.
    editHref:
      post.status === 'approved'
        ? undefined
        : `/profile/posts/${post.kind}/${post.id}/edit`,
    postViews,
  };
}

function listingRow(listing: ToletListing, analytics?: ToletListingStats): DashboardRow {
  const status = TOLET_LISTING_STATUS_INFO[listing.status];
  return {
    source: 'tolet',
    id: listing.id,
    title: listing.title,
    image: listing.photos[0],
    typeLabel: 'বাসা ভাড়া',
    categoryLabel: TOLET_PROPERTY_TYPE_INFO[listing.propertyType].shortLabelBn,
    date: listing.createdAt,
    statusLabel: status.labelBn,
    statusClass: status.badgeClass,
    bucket:
      listing.status === 'pending_review'
        ? 'pending'
        : listing.status === 'approved' || listing.status === 'rejected'
          ? listing.status
          : 'other',
    rejectionReason: listing.rejectionReason,
    viewHref: `/tolet/${listing.id}`,
    editHref: `/profile/tolet/${listing.id}/edit`,
    canArchive: listing.status !== 'archived' && listing.status !== 'suspended',
    canRemove: true,
    statusFilter: listing.status === 'pending_review' ? 'pending' :
      listing.status === 'approved' ? 'published' :
        listing.status === 'archived' ? 'archived' :
          listing.status === 'unavailable' ? 'closed' : listing.status,
    categoryFilter: 'tolet',
    listing,
    analytics,
  };
}

function serviceListingRow(listing: ServiceListing): DashboardRow {
  const status = listing.status ?? 'draft';
  const category = customerServiceCategoryForListing(listing.category, listing.tags);
  const categoryLabels: Record<string, string> = {
    vehicle: 'গাড়ি ভাড়া',
    gari: 'গাড়ি',
    auto: 'অটো',
    cng: 'CNG',
    electrician: 'ইলেকট্রিশিয়ান',
    plumber: 'প্লাম্বার',
    ac_repair: 'AC মেরামত',
    fridge_repair: 'ফ্রিজ মেরামত',
    home_moving: 'বাসা পাল্টানো',
    coaching: 'কোচিং',
    wifi: 'WiFi',
  };
  const categoryLabel = category === 'coaching'
    ? COACHING_CATEGORIES.find((item) => item.id === listing.coachingCategory)?.labelBn
    : category === 'wifi'
      ? 'ইন্টারনেট সেবা'
      : undefined;
  const editHref = category === 'coaching' || category === 'wifi'
    ? `/dashboard/${category}/${listing.id}/edit`
    : `/dashboard/service-listings/${listing.id}/edit`;
  const viewHref = status !== 'approved'
    ? editHref
    : listing.category === 'vehicle'
      ? `/gari-auto-cng/${listing.slug}`
      : category === 'coaching' || category === 'wifi'
        ? `/${category}/${listing.slug}`
        : `/service-listings/${listing.category}/${listing.slug}`;
  return {
    source: 'service_listing',
    id: listing.id,
    title: listing.titleBn,
    image: listing.imageUrl || listing.logoUrl,
    typeLabel: category ? categoryLabels[category] : categoryLabels[listing.category] ?? 'সেবা তালিকা',
    categoryLabel,
    date: listing.updatedAt || listing.createdAt,
    statusLabel: SERVICE_LISTING_STATUS_META[status].labelBn,
    statusClass: status === 'approved'
      ? 'bg-brand-50 text-brand-800'
      : SERVICE_LISTING_STATUS_META[status].className,
    bucket: status === 'pending'
      ? 'pending'
      : status === 'approved' || status === 'rejected'
        ? status
        : 'other',
    statusFilter: status === 'approved'
      ? 'published'
      : status === 'pending'
        ? 'pending'
        : status === 'rejected'
          ? 'needs_edit'
          : status,
    categoryFilter: category ?? listing.category,
    rejectionReason: listing.rejectionReason,
    viewHref,
    editHref,
    canRemove: true,
    serviceListing: listing,
  };
}

function profileRow(profile: HomeTutorProfile | BloodDonorProfile, kind: 'tutor' | 'donor'): DashboardRow {
  const status = profile.status;
  const labels: Record<string, string> = {
    draft: 'জমা দেওয়া হয়নি',
    pending_approval: 'অনুমোদনের অপেক্ষায়',
    approved: 'প্রকাশিত',
    rejected: 'সংশোধন প্রয়োজন',
    paused: 'বিরতি',
    suspended: 'স্থগিত',
  };
  return {
    source: kind,
    id: profile.id,
    title: profile.fullName,
    typeLabel: kind === 'tutor' ? 'গৃহশিক্ষক' : 'রক্তদাতা',
    categoryFilter: kind,
    date: profile.createdAt,
    statusLabel: labels[status] || status,
    statusClass: status === 'approved' ? 'bg-brand-50 text-brand-800'
      : status === 'pending_approval' ? 'bg-amber-100 text-amber-900'
        : status === 'rejected' ? 'bg-red-50 text-red-800' : 'bg-mist-100 text-ink-700',
    bucket: status === 'pending_approval' ? 'pending'
      : status === 'approved' ? 'approved'
        : status === 'rejected' ? 'rejected' : 'other',
    statusFilter: status === 'approved' ? 'published'
      : status === 'pending_approval' ? 'pending'
        : status === 'rejected' ? 'needs_edit' : status,
    image: profile.profilePhotoUrl,
    rejectionReason: profile.rejectionReason,
    canRemove: false,
    viewHref: status === 'approved'
      ? kind === 'tutor' ? `/home-tutor/${profile.id}` : `/blood-donor/${profile.id}`
      : kind === 'tutor' ? '/profile/home-tutor' : '/profile/blood-donor/setup',
    editHref: status === 'suspended' || status === 'paused'
      ? undefined
      : kind === 'tutor' ? '/profile/home-tutor/edit' : '/profile/blood-donor/edit',
  };
}

export function communityDraftRow(
  kind: PostKind,
  values: Record<string, string>,
  date: string,
  image?: string
): DashboardRow {
  const labels: Record<PostKind, string> = { job: 'চাকরি', buy_sell: 'কেনাবেচা' };
  return {
    source: 'draft',
    id: `draft-${kind}`,
    title: values.title || labels[kind] + ' (জমা দেওয়া হয়নি)',
    image,
    typeLabel: labels[kind],
    categoryFilter: kind,
    date,
    statusLabel: 'জমা দেওয়া হয়নি',
    statusClass: 'bg-mist-100 text-ink-700',
    bucket: 'other',
    statusFilter: 'draft',
    viewHref: kind === 'job' ? '/jobs/create' : '/buy-sell/create',
    editHref: kind === 'job' ? '/jobs/create' : '/buy-sell/create',
    canRemove: true,
    draftKind: kind,
  };
}

/** All customer-managed profile and post rows, newest first. */
export function mergeRows(
  posts: CommunityPost[],
  listings: ToletListing[],
  tutor?: HomeTutorProfile | null,
  donor?: BloodDonorProfile | null,
  drafts: DashboardRow[] = [],
  listingStats: Record<string, ToletListingStats> = {},
  postViewsBySlug: Record<string, number> = {},
  serviceListings: ServiceListing[] = []
): DashboardRow[] {
  return [
    ...posts.map((post) => postRow(post, postViewsBySlug[post.slug])),
    ...listings.map((listing) => listingRow(listing, listingStats[listing.id])),
    ...serviceListings.map(serviceListingRow),
    ...(tutor ? [profileRow(tutor, 'tutor')] : []),
    ...(donor ? [profileRow(donor, 'donor')] : []),
    ...drafts,
  ].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

export function bucketOf(row: DashboardRow): StatusBucket {
  return row.bucket;
}
