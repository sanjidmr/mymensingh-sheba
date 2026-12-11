import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'গাড়ি, অটো ও CNG ভাড়া — ময়মনসিংহ শেবা',
  description: 'ময়মনসিংহে গাড়ি, অটো ও CNG তালিকা দেখুন এবং সেবাদাতার সঙ্গে সরাসরি যোগাযোগ করুন।',
  robots: { index: false, follow: true },
};

export function generateStaticParams() {
  return [{ service: 'car' }, { service: 'auto' }, { service: 'cng' }];
}

export default function RetiredVehicleBookingPage() {
  redirect('/gari-auto-cng');
}
