import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ReceiptGeneratorForm, { type ReceiptPrefill, type ReceiptServiceOption } from '@/components/admin/ReceiptGeneratorForm';
import { AdminError } from '@/components/admin/States';
import { PageHeader } from '@/components/admin/PageHeader';
import { LAUNCH_SERVICES } from '@/lib/services-data';
import { fetchReceiptPaymentSummary, fetchReceiptSource, type ReceiptSourceType } from '@/lib/admin/receipts';

export const dynamic = 'force-dynamic';

const serviceOptions: ReceiptServiceOption[] = [
  ...LAUNCH_SERVICES.map(({ slug, nameBn }) => ({ slug, name: nameBn })),
  { slug: 'basha-paltano', name: 'বাসা পাল্টানো' },
  { slug: 'kajer-bua', name: 'কাজের বুয়া' },
];

function isReceiptSourceType(value: string): value is ReceiptSourceType {
  return value === 'service_request' || value === 'vehicle_request' || value === 'vehicle_booking';
}

export default async function NewReceiptPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedParams = await searchParams;
  const rawSourceId = Array.isArray(resolvedParams.sourceId) ? resolvedParams.sourceId[0] : resolvedParams.sourceId;
  const legacyRequestId = Array.isArray(resolvedParams.requestId) ? resolvedParams.requestId[0] : resolvedParams.requestId;
  const rawSourceType = Array.isArray(resolvedParams.sourceType) ? resolvedParams.sourceType[0] : resolvedParams.sourceType;
  const sourceId = rawSourceId || legacyRequestId || '';
  const sourceType = rawSourceType || (legacyRequestId ? 'service_request' : '');
  let prefill: ReceiptPrefill | null = null;
  let pageError = '';

  if (sourceId) {
    try {
      if (!isReceiptSourceType(sourceType)) {
        pageError = 'রিকোয়েস্টের ধরন সঠিক নয়।';
      } else {
        const source = await fetchReceiptSource(sourceType, sourceId);
        if (!source) {
          pageError = 'এই বুকিং বা রিকোয়েস্টটি পাওয়া যায়নি। সংশ্লিষ্ট তালিকা থেকে আবার নির্বাচন করুন।';
        } else {
          const paymentSummary = await fetchReceiptPaymentSummary(sourceType, source.sourceId);
          const serviceSlug = serviceOptions.some((service) => service.slug === source.serviceSlug)
            ? source.serviceSlug
            : serviceOptions[0].slug;
          prefill = { ...source, ...paymentSummary, serviceSlug };
        }
      }
    } catch (error) {
      pageError = error instanceof Error ? error.message : 'রিকোয়েস্টের তথ্য লোড করা যায়নি।';
    }
  }

  return (
    <>
      <PageHeader
        title="রসিদ তৈরি করুন"
        description="গ্রাহকের পেমেন্টের জন্য ব্র্যান্ডেড, যাচাইযোগ্য রসিদ তৈরি করুন। তারিখ, সময় ও অনন্য রসিদ নম্বর সার্ভার থেকে যুক্ত হবে।"
        breadcrumb={{ href: '/admin/receipts', label: 'রসিদের ইতিহাস' }}
        actions={<Link href="/admin/receipts" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-admin-border bg-white px-3 text-sm font-semibold text-admin-text"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> ইতিহাস</Link>}
      />
      {pageError && <AdminError title="রিকোয়েস্ট প্রিফিল করা যায়নি" message={pageError} className="mb-4" />}
      <ReceiptGeneratorForm services={serviceOptions} prefill={prefill} />
    </>
  );
}
