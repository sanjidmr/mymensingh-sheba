'use client';

import { use, useEffect, useState } from 'react';
import CustomerServicePostForm from '@/components/catalog/CustomerServicePostForm';
import { fetchMyServiceListing } from '@/lib/catalog-service';
import { customerServiceCategoryForListing, type ServiceListing } from '@/lib/catalog-types';
import { useAuth } from '@/lib/auth-context';

export default function EditServiceListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user } = useAuth();
  const [listing, setListing] = useState<ServiceListing | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchMyServiceListing(id).then((row) => {
      if (!active) return;
      if (!row || row.ownerId !== user?.id) setError('তালিকাটি পাওয়া যায়নি অথবা সম্পাদনার অনুমতি নেই।');
      else setListing(row);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'তালিকা লোড করা যায়নি।');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id, user?.id]);

  if (loading) return <p className="p-8 text-center text-sm text-ink-500">তালিকা লোড হচ্ছে…</p>;
  if (error) return <p role="alert" className="mx-auto mt-8 max-w-2xl rounded-lg bg-rose-50 p-4 text-sm text-rose-800">{error}</p>;
  if (!listing) return null;
  const category = customerServiceCategoryForListing(listing.category, listing.tags);
  if (!category || category === 'coaching' || category === 'wifi') {
    return <p role="alert" className="mx-auto mt-8 max-w-2xl rounded-lg bg-rose-50 p-4 text-sm text-rose-800">এই ধরনের পোস্ট এখানে সম্পাদনা করা যায় না।</p>;
  }
  return <CustomerServicePostForm initialCategory={category} initialListing={listing} />;
}
