import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { AdminError } from '@/components/admin/States';
import ReceiptDocument from '@/components/admin/ReceiptDocument';
import ReceiptPrintActions from '@/components/admin/ReceiptPrintActions';
import { fetchPaymentReceipt } from '@/lib/admin/receipts';

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return [{ id: '__app_dynamic__' }];
}

export default async function ReceiptDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let receipt;
  try {
    receipt = await fetchPaymentReceipt(id);
  } catch (error) {
    return (
      <>
        <PageHeader title="রসিদ" breadcrumb={{ href: '/admin/receipts', label: 'রসিদের ইতিহাস' }} />
        <AdminError title="রসিদ লোড করা যায়নি" message={error instanceof Error ? error.message : undefined} />
      </>
    );
  }
  if (!receipt) notFound();

  return (
    <>
      <PageHeader
        title="পেমেন্ট রসিদ"
        description="এই রসিদটি তৈরির সময়কার গ্রাহক ও পেমেন্টের তথ্য সংরক্ষণ করে; পরে মূল রিকোয়েস্ট বদলালেও এটি অপরিবর্তিত থাকবে।"
        breadcrumb={{ href: '/admin/receipts', label: 'রসিদের ইতিহাস' }}
        count={receipt.receipt_id}
      />
      <div className="receipt-screen-actions mx-auto mb-4 flex max-w-[820px] justify-end rounded-xl border border-admin-border bg-white p-3 shadow-sm">
        <ReceiptPrintActions />
      </div>
      <ReceiptDocument receipt={receipt} />
      <div className="receipt-screen-actions mx-auto mt-4 flex max-w-[820px] justify-end">
        <Link href="/admin/receipts/new" className="text-sm font-semibold text-admin-navy hover:underline">আরেকটি রসিদ তৈরি করুন</Link>
      </div>
    </>
  );
}
