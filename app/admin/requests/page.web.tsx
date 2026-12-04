import Link from 'next/link';
import { AdminTable, type AdminColumn } from '@/components/admin/AdminTable';
import { AdminSearch, ClearFilters } from '@/components/admin/AdminSearch';
import { FilterNav } from '@/components/admin/FilterNav';
import { DateRangeFilter } from '@/components/admin/DateRangeFilter';
import { AdminEmpty, AdminError } from '@/components/admin/States';
import { PageHeader } from '@/components/admin/PageHeader';
import { StatCard } from '@/components/admin/StatCard';
import { TablePager } from '@/components/admin/TablePager';
import RequestStatusDropdown from '@/components/admin/RequestStatusDropdown';
import AdminQueueBadgeSeen from '@/components/admin/AdminQueueBadgeSeen';
import { FilePlus2 } from 'lucide-react';
import { fetchServiceRequests, fetchStaffAssignmentFilterOptions, parseListParams, type AdminRequestRow } from '@/lib/admin/queries';
import { formatDateTime, STATUS_OPTIONS } from '@/lib/admin/format';
import { ACTIVE_HOME_SERVICE_SLUGS, SERVICE_REQUEST_STATUSES } from '@/lib/admin/service-request-constants';
import { getAllMCCAreas } from '@/lib/locations';

export const dynamic = 'force-dynamic';

const SERVICE_LABEL: Record<string, string> = {
  electrician: 'ইলেকট্রিশিয়ান',
  plumber: 'প্লাম্বার',
  'basha-paltano': 'বাসা বদলানো',
  'home-moving': 'বাসা বদলানো (পুরোনো রেকর্ড)',
  'ac-fridge': 'AC ও ফ্রিজ মেরামত',
};

const columns: AdminColumn<AdminRequestRow>[] = [
  {
    key: 'request',
    header: 'রিকোয়েস্ট',
    mobilePrimary: true,
    render: (row) => (
      <span className="block min-w-0">
        <span className="block font-mono text-xs font-bold text-admin-primary">{row.reference_code || row.id}</span>
        <span className="mt-1 block break-words font-semibold">{SERVICE_LABEL[row.service_slug] ?? 'সেবা অনুরোধ'}</span>
        {row.service_type && <span className="block break-words text-xs text-admin-muted">{row.service_type}</span>}
      </span>
    ),
  },
  {
    key: 'customer',
    header: 'গ্রাহক',
    render: (row) => (
      <span className="block min-w-32">
        <span className="block break-words">{row.contact_name || row.customer_full_name || 'নাম উল্লেখ নেই'}</span>
        <span className="block text-xs text-admin-muted">{row.contact_phone || 'নম্বর উল্লেখ নেই'}</span>
      </span>
    ),
  },
  {
    key: 'receipt',
    header: 'পেমেন্ট রসিদ',
    render: (row) => (
      <Link
        href={`/admin/receipts/new?sourceType=service_request&sourceId=${encodeURIComponent(row.id)}`}
        className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-800/20 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
      >
        <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
        রসিদ তৈরি করুন
      </Link>
    ),
  },
  {
    key: 'area',
    header: 'এলাকা',
    render: (row) => row.area_id || 'উল্লেখ নেই',
  },
  {
    key: 'worker',
    header: 'নির্ধারিত কর্মী',
    render: (row) => row.assigned_worker_name || row.profile_title || 'নির্ধারিত নয়',
  },
  {
    key: 'status',
    header: 'স্টատուս',
    render: (row) => <RequestStatusDropdown requestId={row.id} serviceSlug={row.service_slug} initialStatus={row.status} />,
  },
  {
    key: 'date',
    header: 'জমার সময়',
    hideOnMobile: true,
    render: (row) => <span className="text-xs text-admin-muted">{formatDateTime(row.created_at)}</span>,
  },
];

export default async function AdminRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedSearchParams = await searchParams;
  const params = parseListParams(resolvedSearchParams, { pageSize: 20 });
  const result = await fetchServiceRequests(params);
  if (result.unavailable) {
    return (
      <>
        <PageHeader title="হোম সার্ভিস রিকোয়েস্ট" description="বাসাবাড়ির সেবা অনুরোধ পর্যালোচনা, কর্মী নির্ধারণ ও অগ্রগতি পরিচালনা করুন।" />
        <AdminError title="রিকোয়েস্ট লোড করা যায়নি" message={result.error} />
      </>
    );
  }

  let workerOptions: { value: string; label: string }[] = [];
  let workerLoadError = '';
  try {
    const workers = await fetchStaffAssignmentFilterOptions();
    workerOptions = workers.map((worker) => ({
      value: worker.id,
      label: `${worker.name_bn} · ${SERVICE_LABEL[worker.service_slug] ?? 'সেবা'}`,
    }));
  } catch (error) {
    workerLoadError = error instanceof Error ? error.message : 'কর্মী তালিকা লোড করা যায়নি।';
  }
  const areaOptions = getAllMCCAreas({ activeOnly: true }).map(({ id, nameBn }) => ({ value: id, label: nameBn }));
  const counts = result.counts.statuses;
  const otherCount = ['reviewing', 'contacted', 'rejected'].reduce((total, status) => total + (counts[status] ?? 0), 0);

  return (
    <>
      <AdminQueueBadgeSeen queue="requests" />
      <PageHeader
        title="হোম সার্ভিস রিকোয়েস্ট"
        description="চালু সেবার অনুরোধ পর্যালোচনা, উপযুক্ত কর্মী নির্ধারণ এবং অগ্রগতি ট্র্যাক করুন।"
        count={`মোট ${result.counts.total} টি রিকোয়েস্ট`}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard label="নতুন / জমা" value={(counts.new ?? 0) + (counts.submitted ?? 0)} tone="attention" />
        <StatCard label="কর্মী নির্ধারিত" value={counts.assigned ?? 0} />
        <StatCard label="কাজ চলছে" value={counts.in_progress ?? 0} tone="attention" />
        <StatCard label="সম্পন্ন" value={counts.completed ?? 0} tone="good" />
        <StatCard label="বাতিল" value={counts.cancelled ?? 0} />
        <StatCard label="অন্যান্য অবস্থা" value={otherCount} />
        <StatCard label="মোট" value={result.counts.total} />
      </div>

      {workerLoadError && <AdminError title="কর্মী ফিল্টার লোড করা যায়নি" message={workerLoadError} className="mb-4" />}
      <div className="mb-4 grid grid-cols-1 gap-2 rounded-admin-card border border-admin-border bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminSearch placeholder="রিকোয়েস্ট আইডি, গ্রাহক বা ফোন খুঁজুন…" />
        <FilterNav id="request-status" label="স্ট্যাটাস" value={params.status ?? ''} placeholder="সব স্ট্যাটাস" options={STATUS_OPTIONS.service_requests.filter(({ value }) => SERVICE_REQUEST_STATUSES.some((status) => status === value))} param="status" searchParams={resolvedSearchParams} />
        <FilterNav id="request-service" label="সেবা" value={params.service ?? ''} placeholder="সব সেবা" options={ACTIVE_HOME_SERVICE_SLUGS.flatMap((value) => SERVICE_LABEL[value] ? [{ value, label: SERVICE_LABEL[value] }] : [])} param="service" searchParams={resolvedSearchParams} />
        <FilterNav id="request-area" label="এলাকা" value={params.area ?? ''} placeholder="সব এলাকা" options={areaOptions} param="area" searchParams={resolvedSearchParams} />
        <FilterNav
          id="request-worker"
          label="কর্মী"
          value={typeof params.worker === 'string' ? params.worker : ''}
          placeholder="সব কর্মী"
          options={[{ value: 'unassigned', label: 'কর্মী নির্ধারিত নয়' }, ...workerOptions]}
          param="worker"
          searchParams={resolvedSearchParams}
        />
        <div className="lg:col-span-2"><DateRangeFilter /></div>
        <div className="sm:col-span-2 lg:col-span-4"><ClearFilters searchParams={resolvedSearchParams} /></div>
      </div>

      <AdminTable
        columns={columns}
        rows={result.rows}
        getKey={(row) => row.id}
        getHref={(row) => `/admin/requests/${row.id}/operations`}
        caption="হোম সার্ভিস রিকোয়েস্ট তালিকা"
        empty={<AdminEmpty title="কোনো রিকোয়েস্ট পাওয়া যায়নি" description="সার্চ বা ফিল্টার পরিবর্তন করুন। নতুন রিকোয়েস্ট এলে এখানে দেখাবে।" />}
      />
      <TablePager page={result.page} pageSize={result.pageSize} total={result.total} searchParams={resolvedSearchParams} />
      <p className="mt-3 text-xs text-admin-muted">
        Worker assignment is available for supported home-service categories.{' '}
        <Link href="/admin/services" className="font-semibold text-admin-navy underline">কর্মী ব্যবস্থাপনা</Link>
      </p>
    </>
  );
}
