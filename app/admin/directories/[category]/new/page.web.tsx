import { notFound } from 'next/navigation';
import ServiceListingForm from '@/components/admin/ServiceListingForm';
import type { ServiceCategory } from '@/lib/catalog-types';

type FormServiceCategory = Exclude<ServiceCategory, 'bus'>;
const CATEGORIES: FormServiceCategory[] = ['wifi', 'coaching'];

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
  return <ServiceListingForm category={category as FormServiceCategory} />;
}
