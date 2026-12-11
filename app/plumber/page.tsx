import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveServiceMetadata } from '@/lib/service-seo';

export async function generateMetadata(): Promise<Metadata> {
  return resolveServiceMetadata('plumber', {
    title: 'প্লাম্বার — ময়মনসিংহ শেবা',
    description: 'ময়মনসিংহের প্লাম্বারদের তালিকা দেখুন এবং সরাসরি যোগাযোগ করুন।',
    canonical: '/plumber',
  });
}

export default function PlumberPage() {
  redirect('/service-listings/plumber');
}