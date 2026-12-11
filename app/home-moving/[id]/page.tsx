import { redirect } from 'next/navigation';

export function generateStaticParams() {
  return [{ "id": '__app_dynamic__' }];
}

export default async function HomeMovingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  redirect('/service-listings/home_moving');
}