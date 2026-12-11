import type { Metadata } from 'next';
import CustomerServicePostForm from '@/components/catalog/CustomerServicePostForm';
import type { CustomerListingCategory } from '@/lib/catalog-types';

export const metadata: Metadata = {
  title: 'নতুন সেবা পোস্ট — ময়মনসিংহ শেবা',
  robots: { index: false, follow: false },
};

const CATEGORIES: CustomerListingCategory[] = [
  'gari', 'auto', 'cng', 'electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving',
];

export default async function NewServiceListingPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; group?: string }>;
}) {
  const { category: selected, group: selectedGroup } = await searchParams;
  const initialGroup = selectedGroup === 'vehicle' || selectedGroup === 'service' ? selectedGroup : undefined;
  const initialCategory = CATEGORIES.find((category) => category === selected &&
    (!initialGroup || (initialGroup === 'vehicle'
      ? ['gari', 'auto', 'cng'].includes(category)
      : ['electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'].includes(category))));
  return <CustomerServicePostForm initialCategory={initialCategory} initialGroup={initialGroup} />;
}
