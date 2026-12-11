import type { Metadata } from 'next';
import RepairServiceDirectory from '@/components/catalog/RepairServiceDirectory';

export const metadata: Metadata = {
  title: 'AC ও ফ্রিজ মেরামত — ময়মনসিংহ শেবা',
  description: 'ময়মনসিংহের AC ও ফ্রিজ মেরামত সেবাদাতাদের তালিকা দেখুন ও সরাসরি যোগাযোগ করুন।',
  alternates: { canonical: '/service-listings/ac-fridge' },
};

export default function AcFridgeServiceListingsPage() {
  return <RepairServiceDirectory />;
}
