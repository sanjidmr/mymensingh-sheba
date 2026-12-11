import { toletToPreviewCard, donorToPreviewCard, tutorToPreviewCard, vehicleToPreviewCard, postToPreviewCard } from '@/lib/home-preview';
import type { HomePreviewCard } from '@/lib/home-preview';
import { fetchPublicListings } from '@/lib/tolet-service';
import { fetchPublishedDonors } from '@/lib/blood-donor-service';
import { fetchPublishedTutors } from '@/lib/home-tutor-service';
import {
  fetchServiceListings,
  fetchApprovedPosts,
  fetchApprovedPostPreviewsByKind,
} from '@/lib/catalog-service';

export const loadToletCards = (): Promise<HomePreviewCard[]> =>
  fetchPublicListings().then((listings) => listings.map(toletToPreviewCard));

export const loadDonorCards = (): Promise<HomePreviewCard[]> =>
  fetchPublishedDonors().then((donors) => donors.map(donorToPreviewCard));

export const loadTutorCards = (): Promise<HomePreviewCard[]> =>
  fetchPublishedTutors().then((tutors) => tutors.map(tutorToPreviewCard));

/** সর্বশেষ অনুমোদিত customer ও admin গাড়ি / অটো / CNG তালিকা। */
export const loadVehicleCards = (): Promise<HomePreviewCard[]> =>
  fetchServiceListings('vehicle')
    .then((listings) =>
      listings
        .sort(
          (a, b) =>
            new Date(b.publishedAt || b.createdAt).getTime() -
            new Date(a.publishedAt || a.createdAt).getTime()
        )
        .map(vehicleToPreviewCard)
    );

/** কেনাবেচা — approved marketplace posts. */
export const loadMarketCards = (): Promise<HomePreviewCard[]> =>
  fetchApprovedPosts('buy_sell').then((posts) => posts.map(postToPreviewCard));

/** চাকরি ও কেনাবেচা — একই স্থানীয় কমিউনিটি ফিডের সর্বশেষ পোস্ট। */
export const loadCommunityPostCards = (): Promise<HomePreviewCard[]> =>
  fetchApprovedPostPreviewsByKind(['job', 'buy_sell']).then((posts) =>
    posts.map(postToPreviewCard)
  );