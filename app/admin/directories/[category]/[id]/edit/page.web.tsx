import { notFound } from 'next/navigation';
import ServiceListingForm from '@/components/admin/ServiceListingForm';
import AdminCustomerServiceListingForm from '@/components/admin/AdminCustomerServiceListingForm';
import ListingSubEntities from '@/components/admin/ListingSubEntities';
import { AdminError } from '@/components/admin/States';
import { PageHeader } from '@/components/admin/PageHeader';
import { fetchAdminServiceListing } from '@/lib/admin/queries';
import type { ServiceCategory } from '@/lib/catalog-types';

type FormServiceCategory = Exclude<ServiceCategory, 'bus'>;
const CATEGORIES: FormServiceCategory[] = ['wifi', 'coaching', 'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'];
const CUSTOMER_CATEGORIES = ['electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'] as const;

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return [{ "category": '__app_dynamic__', "id": '__app_dynamic__' }];
}

export default async function EditServiceListingPage({
  params,
}: {
  params: Promise<{ category: string; id: string }>;
}) {
  const { category, id } = await params;
  if (!CATEGORIES.includes(category as FormServiceCategory)) notFound();
  let listing;
  try {
    listing = await fetchAdminServiceListing(id);
  } catch (error) {
    return (
      <>
        <PageHeader title="তালিকা সম্পাদনা" breadcrumb={{ href: `/admin/directories/${category}`, label: 'তালিকা' }} />
        <AdminError title="তালিকা লোড করা যায়নি" message={error instanceof Error ? error.message : undefined} />
      </>
    );
  }
  if (!listing || listing.category !== category) notFound();
  if (CUSTOMER_CATEGORIES.includes(category as (typeof CUSTOMER_CATEGORIES)[number])) {
    return <AdminCustomerServiceListingForm category={category as (typeof CUSTOMER_CATEGORIES)[number]} listing={listing} />;
  }
  return (
    <div className="space-y-6">
      <ServiceListingForm category={category as FormServiceCategory} listing={listing} />
      <ListingSubEntities category={category as ServiceCategory} listingId={listing.id} />
    </div>
  );
}
