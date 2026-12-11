import { redirect } from 'next/navigation';

export function generateStaticParams() {
  return [{ "id": '__app_dynamic__' }];
}

export default async function AcFridgeDetailRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  redirect('/service-listings/ac-fridge');
}
