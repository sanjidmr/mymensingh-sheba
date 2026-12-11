import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { resolveServiceMetadata } from '@/lib/service-seo';

export async function generateMetadata(): Promise<Metadata> {
  return resolveServiceMetadata('electrician', {
    title: 'ইলেকট্রিশিয়ান — ময়মনসিংহ শেবা',
    description: 'ময়মনসিংহের যাচাইকৃত ইলেকট্রিশিয়ানদের তালিকা দেখুন ও সরাসরি যোগাযোগ করুন।',
    canonical: '/electrician',
  });
}

export default function ElectricianPage() {
  redirect('/service-listings/electrician');
}