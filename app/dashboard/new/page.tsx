import type { Metadata } from 'next';
import ProfileManager from '@/app/dashboard/profiles/ProfileManager';

export const metadata: Metadata = {
  title: 'নতুন পোস্ট করুন — ময়মনসিংহ শেবা',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ProfileManager />;
}
