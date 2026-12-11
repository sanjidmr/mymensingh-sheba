import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveServiceMetadata } from '@/lib/service-seo';

export async function generateMetadata(): Promise<Metadata> {
  return resolveServiceMetadata('home-moving', {
    title: 'বাসা পাল্টানো — ময়মনসিংহ শেবা',
    description: 'ময়মনসিংহের বাসা স্থানান্তর সেবাদাতাদের তালিকা দেখুন এবং সরাসরি যোগাযোগ করুন।',
    canonical: '/basha-paltano',
  });
}

export default function BashaPaltanoPage() {
  redirect('/service-listings/home_moving');
}