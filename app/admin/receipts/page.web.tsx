import Link from 'next/link';
import { FilePlus2, Search } from 'lucide-react';
import { PageHeader } from '@/components/admin/PageHeader';
import { AdminError, AdminEmpty } from '@/components/admin/States';
import { AdminTable, type AdminColumn } from '@/components/admin/AdminTable';
import { formatDateTime } from '@/lib/admin/format';
import { fetchPaymentReceiptHistory, type AdminPaymentReceipt } from '@/lib/admin/receipts';

export const dynamic = 'force-dynamic';

const columns: AdminColumn<AdminPaymentReceipt>[] = [
  {
    key: 'receipt',
    header: 'রসিদ নম্বর',
    mobilePrimary: true,
    render: (row) => <span className="font-mono text-xs font-bold text-admin-primary">{row.receipt_id}</span>,
  },
  {
    key: 'customer',
    header: 'গ্রাহক',
    render: (row) => <span className="block min-w-32"><span className="block font-semibold">{row.customer_name}</span><span className="text-xs text-admin-muted">{row.customer_phone}</span></span>,
  },
  {
    key: 'service',
    header: 'সেবা',
    render: (row) => <span className="break-words">{row.service_name}</span>,
  },
  {
    key: 'type',
    header: 'রসিদের ধরন',
    render: (row) => <span className="block min-w-32 text-xs font-semibold">{{
      booking_confirmation: 'বুকিং নিশ্চিতকরণ',
      advance_payment: 'অগ্রিম পেমেন্ট',
      partial_payment: 'আংশিক পেমেন্ট',
      full_payment: 'সম্পূর্ণ পেমেন্ট',
    }[row.receipt_type]}</span>,
  },
  {
    key: 'amount',
    header: 'এই পেমেন্ট / বকেয়া',
    render: (row) => (
      <span className="block min-w-32 whitespace-nowrap text-xs">
        <span className="block font-semibold">৳{row.current_payment_amount.toLocaleString('bn-BD')}</span>
        <span className="text-admin-muted">পরিশোধিত ৳{row.total_paid_amount.toLocaleString('bn-BD')} · বকেয়া ৳{row.due_amount.toLocaleString('bn-BD')}</span>
      </span>
    ),
  },
  {
    key: 'status',
    header: 'পেমেন্ট অবস্থা',
    render: (row) => {
      const status = {
        paid: { label: 'সম্পূর্ণ পরিশোধিত', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
        partially_paid: { label: 'আংশিক পরিশোধিত', className: 'border-amber-200 bg-amber-50 text-amber-800' },
        unpaid: { label: 'পেমেন্ট বাকি', className: 'border-rose-200 bg-rose-50 text-rose-800' },
      }[row.payment_status];
      return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>;
    },
  },
  {
    key: 'date',
    header: 'তৈরির সময়',
    hideOnMobile: true,
    render: (row) => <span className="whitespace-nowrap text-xs text-admin-muted">{formatDateTime(row.created_at)}</span>,
  },
];

function value(params: Record<string, string | string[] | undefined>, key: string): string {
  const candidate = params[key];
  return (Array.isArray(candidate) ? candidate[0] : candidate)?.trim() ?? '';
}

export default async function ReceiptHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const term = value(params, 'search');
  const from = value(params, 'from');
  const to = value(params, 'to');
  const page = Math.max(1, Number.parseInt(value(params, 'page') || '1', 10) || 1);
  const result = await fetchPaymentReceiptHistory({ search: term, from, to, page });
  const query = new URLSearchParams();
  if (term) query.set('search', term);
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  const queryString = query.toString();
  const pageHref = (nextPage: number) => `/admin/receipts?${queryString ? `${queryString}&` : ''}page=${nextPage}`;

  return (
    <>
      <PageHeader
        title="রসিদের ইতিহাস"
        description="তৈরি করা পেমেন্ট রসিদ দেখুন, খুঁজুন এবং PDF হিসেবে সংরক্ষণ বা প্রিন্ট করুন।"
        count={`মোট ${result.total.toLocaleString('bn-BD')} টি রসিদ`}
        actions={<Link href="/admin/receipts/new" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-900 px-4 text-sm font-semibold text-white hover:bg-emerald-800"><FilePlus2 className="h-4 w-4" aria-hidden="true" /> রসিদ তৈরি করুন</Link>}
      />

      <form method="get" className="mb-4 grid gap-2 rounded-xl border border-admin-border bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(240px,1fr)_180px_180px_auto]">
        <label className="relative block">
          <span className="sr-only">গ্রাহক, ফোন বা রসিদ নম্বর খুঁজুন</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-admin-muted" aria-hidden="true" />
          <input name="search" defaultValue={term} placeholder="নাম, ফোন বা রসিদ নম্বর…" className="min-h-11 w-full rounded-lg border border-admin-border pl-9 pr-3 text-sm" />
        </label>
        <label className="text-xs font-semibold text-admin-muted">তারিখ থেকে<input type="date" name="from" defaultValue={from} className="mt-1 block min-h-11 w-full rounded-lg border border-admin-border px-2 text-sm font-normal text-admin-text" /></label>
        <label className="text-xs font-semibold text-admin-muted">তারিখ পর্যন্ত<input type="date" name="to" defaultValue={to} className="mt-1 block min-h-11 w-full rounded-lg border border-admin-border px-2 text-sm font-normal text-admin-text" /></label>
        <button type="submit" className="min-h-11 self-end rounded-lg border border-admin-border bg-admin-page px-4 text-sm font-semibold text-admin-text hover:bg-white">খুঁজুন</button>
      </form>

      {result.error ? (
        <AdminError title="রসিদের ইতিহাস লোড করা যায়নি" message={result.error} />
      ) : (
        <>
          <AdminTable
            columns={columns}
            rows={result.rows}
            getKey={(row) => row.id}
            getHref={(row) => `/admin/receipts/${row.id}`}
            caption="পেমেন্ট রসিদের ইতিহাস"
            empty={<AdminEmpty title="কোনো রসিদ পাওয়া যায়নি" description="নতুন রসিদ তৈরি করুন অথবা অনুসন্ধানের শর্ত পরিবর্তন করুন।" action={<Link href="/admin/receipts/new" className="font-semibold text-admin-navy underline">রসিদ তৈরি করুন</Link>} />}
          />
          <div className="mt-4 flex items-center justify-between gap-3 text-xs text-admin-muted">
            <span>পৃষ্ঠা {page.toLocaleString('bn-BD')} / {Math.max(1, Math.ceil(result.total / result.pageSize)).toLocaleString('bn-BD')}</span>
            <div className="flex gap-2">
              {page > 1 && <Link href={pageHref(page - 1)} className="rounded-lg border border-admin-border bg-white px-3 py-2 font-semibold">আগের</Link>}
              {page * result.pageSize < result.total && <Link href={pageHref(page + 1)} className="rounded-lg border border-admin-border bg-white px-3 py-2 font-semibold">পরের</Link>}
            </div>
          </div>
        </>
      )}
    </>
  );
}
