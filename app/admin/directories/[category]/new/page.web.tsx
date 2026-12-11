import { notFound } from 'next/navigation';
import ServiceListingForm from '@/components/admin/ServiceListingForm';
import AdminCustomerServiceListingForm from '@/components/admin/AdminCustomerServiceListingForm';
import type { ServiceCategory } from '@/lib/catalog-types';

type FormServiceCategory = Exclude<ServiceCategory, 'bus'>;
const CATEGORIES: FormServiceCategory[] = ['wifi', 'coaching', 'vehicle', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'];
const CUSTOMER_CATEGORIES = ['electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'] as const;

export function generateStaticParams() {
  return [{ "category": '__app_dynamic__' }];
}

export default async function NewServiceListingPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  if (!CATEGORIES.includes(category as FormServiceCategory)) notFound();
  if (CUSTOMER_CATEGORIES.includes(category as (typeof CUSTOMER_CATEGORIES)[number])) {
    return <AdminCustomerServiceListingForm category={category as (typeof CUSTOMER_CATEGORIES)[number]} />;
  }
  return <ServiceListingForm category={category as FormServiceCategory} />;
}
