import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveServiceMetadata } from '@/lib/service-seo';

export async function generateMetadata(): Promise<Metadata> {
  return resolveServiceMetadata('ac-fridge', {
    title: 'এসি ও ফ্রিজ মেরামত — ময়মনসিংহ শেবা',
    description: 'ময়মনসিংহের এসি ও ফ্রিজ মেরামতকারীদের তালিকা দেখুন এবং সরাসরি যোগাযোগ করুন।',
    canonical: '/ac-fridge',
  });
}

export default function AcFridgePage() {
  redirect('/service-listings/ac-fridge');
}