import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'বাসা পাল্টানো — ময়মনসিংহ শেবা',
  description: 'ময়মনসিংহের বাসা স্থানান্তর সেবাদাতাদের তালিকা দেখুন এবং সরাসরি যোগাযোগ করুন।',
};

export default function HomeMovingPage() {
  redirect('/service-listings/home_moving');
}
