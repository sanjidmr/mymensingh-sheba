import { redirect } from 'next/navigation';

/** Legacy plumbing profile URL → the direct-contact plumber directory. */
export function generateStaticParams() {
  return [{ "id": '__app_dynamic__' }];
}

export default async function PlumbingDetailRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  redirect('/plumber');
}
