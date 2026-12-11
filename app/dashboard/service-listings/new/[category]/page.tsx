import { notFound, redirect } from 'next/navigation';
const VEHICLE_CATEGORIES = ['gari', 'auto', 'cng'] as const;
const SERVICE_CATEGORIES = ['electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'] as const;
const CATEGORIES = [...VEHICLE_CATEGORIES, ...SERVICE_CATEGORIES];

export default async function NewServiceListingCategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) notFound();
  const group = VEHICLE_CATEGORIES.includes(category as (typeof VEHICLE_CATEGORIES)[number]) ? 'vehicle' : 'service';
  redirect(`/dashboard/service-listings/new?group=${group}&category=${category}`);
}
