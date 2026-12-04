import { getAdminDataClient } from '@/lib/admin/queries';
import { formatDateTime } from '@/lib/admin/format';
import { takaNumberToPaisa } from './receipt-calculations';

export interface AdminPaymentReceipt {
  id: string;
  receipt_id: string;
  verification_reference: string;
  source_request_id: string | null;
  request_reference: string;
  customer_name: string;
  customer_phone: string;
  service_slug: string;
  service_name: string;
  total_amount: number;
  advance_amount: number;
  receipt_type: 'booking_confirmation' | 'advance_payment' | 'partial_payment' | 'full_payment';
  current_payment_amount: number;
  previous_paid_amount: number;
  total_paid_amount: number;
  payment_method: string | null;
  transaction_reference: string | null;
  due_amount: number;
  payment_status: 'paid' | 'partially_paid' | 'unpaid';
  notes: string;
  created_at: string;
}

export interface ReceiptSearch {
  search?: string;
  from?: string;
  to?: string;
  page: number;
}

export type ReceiptSourceType = 'service_request' | 'vehicle_request' | 'vehicle_booking';

export interface ReceiptSourcePrefill {
  sourceType: ReceiptSourceType;
  sourceId: string;
  customerName: string;
  customerPhone: string;
  serviceSlug: string;
  requestReference: string;
  notes: string;
}

const RECEIPT_COLUMNS =
  'id, receipt_id, verification_reference, source_request_id, request_reference, customer_name, customer_phone, service_slug, service_name, total_amount, advance_amount, current_payment_amount, previous_paid_amount, total_paid_amount, receipt_type, payment_method, transaction_reference, due_amount, payment_status, notes, created_at';
const PAGE_SIZE = 25;

function isValidDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dhakaDateBoundary(value: string, nextDay = false): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
  return new Date(date.getTime() - 6 * 60 * 60 * 1000).toISOString();
}

export async function fetchPaymentReceipt(id: string): Promise<AdminPaymentReceipt | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const admin = await getAdminDataClient();
  if (!admin) throw new Error('অ্যাডমিন অনুমতি যাচাই করা যায়নি।');
  const { data, error } = await admin.client
    .from('payment_receipts')
    .select(RECEIPT_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`রসিদ লোড করা যায়নি: ${error.message}`);
  return data as AdminPaymentReceipt | null;
}

export async function fetchPaymentReceiptHistory(filters: ReceiptSearch): Promise<{
  rows: AdminPaymentReceipt[];
  total: number;
  page: number;
  pageSize: number;
  error?: string;
}> {
  const admin = await getAdminDataClient();
  if (!admin) {
    return { rows: [], total: 0, page: filters.page, pageSize: PAGE_SIZE, error: 'অ্যাডমিন অনুমতি যাচাই করা যায়নি।' };
  }
  if (
    (filters.from && !isValidDate(filters.from)) ||
    (filters.to && !isValidDate(filters.to)) ||
    (filters.from && filters.to && filters.from > filters.to)
  ) {
    return { rows: [], total: 0, page: filters.page, pageSize: PAGE_SIZE, error: 'তারিখের ফিল্টার সঠিক নয়।' };
  }

  const from = (filters.page - 1) * PAGE_SIZE;
  let query = admin.client
    .from('payment_receipts')
    .select(RECEIPT_COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  const term = filters.search?.trim().slice(0, 100).replace(/[%_,().*\\'"]/g, ' ').replace(/[\[\]]/g, ' ').trim();
  if (term) {
    query = query.or([
      `customer_name.ilike.%${term}%`,
      `customer_phone.ilike.%${term}%`,
      `receipt_id.ilike.%${term}%`,
      `request_reference.ilike.%${term}%`,
    ].join(','));
  }
  if (isValidDate(filters.from)) query = query.gte('created_at', dhakaDateBoundary(filters.from));
  if (isValidDate(filters.to)) query = query.lt('created_at', dhakaDateBoundary(filters.to, true));

  const { data, count, error } = await query;
  if (error) {
    return { rows: [], total: 0, page: filters.page, pageSize: PAGE_SIZE, error: `রসিদের ইতিহাস লোড করা যায়নি: ${error.message}` };
  }
  return {
    rows: (data ?? []) as AdminPaymentReceipt[],
    total: count ?? 0,
    page: filters.page,
    pageSize: PAGE_SIZE,
  };
}

export async function fetchReceiptSource(
  sourceType: ReceiptSourceType,
  sourceId: string
): Promise<ReceiptSourcePrefill | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sourceId)) return null;
  const admin = await getAdminDataClient();
  if (!admin) throw new Error('অ্যাডমিন অনুমতি যাচাই করা যায়নি।');

  if (sourceType === 'service_request') {
    const { data, error } = await admin.client
      .from('service_requests')
      .select('id, reference_code, service_slug, service_type, contact_name, contact_phone, area_id, address_line, preferred_date, preferred_time, details, pickup_address, destination_address')
      .eq('id', sourceId)
      .maybeSingle();
    if (error) throw new Error(`সার্ভিস রিকোয়েস্ট লোড করা যায়নি: ${error.message}`);
    if (!data) return null;
    const notes = [
      data.service_type ? `সেবার ধরন: ${data.service_type}` : '',
      data.area_id ? `এলাকা: ${data.area_id}` : '',
      data.preferred_date ? `পছন্দের তারিখ: ${data.preferred_date}` : '',
      data.preferred_time ? `পছন্দের সময়: ${data.preferred_time}` : '',
      data.address_line ? `ঠিকানা: ${data.address_line}` : '',
      data.pickup_address ? `পিকআপ ঠিকানা: ${data.pickup_address}` : '',
      data.destination_address ? `গন্তব্য ঠিকানা: ${data.destination_address}` : '',
      data.details ? `রিকোয়েস্টের বিবরণ: ${data.details}` : '',
    ].filter(Boolean).join('\n').slice(0, 2000);
    return {
      sourceType,
      sourceId: data.id,
      customerName: data.contact_name,
      customerPhone: data.contact_phone,
      serviceSlug: data.service_slug,
      requestReference: data.reference_code || data.id,
      notes,
    };
  }

  if (sourceType === 'vehicle_request') {
    const { data, error } = await admin.client
      .from('vehicle_requests')
      .select('id, reference_code, vehicle_kind, vehicle_name, contact_name, contact_phone, pickup_area_id, destination_area_id, travel_date, travel_time, passenger_count, trip_duration, budget, notes')
      .eq('id', sourceId)
      .maybeSingle();
    if (error) throw new Error(`গাড়ি রিকোয়েস্ট লোড করা যায়নি: ${error.message}`);
    if (!data) return null;
    const details = [
      data.vehicle_name || data.vehicle_kind ? `যানবাহন: ${data.vehicle_name || data.vehicle_kind}` : '',
      data.pickup_area_id ? `পিকআপ এলাকা: ${data.pickup_area_id}` : '',
      data.destination_area_id ? `গন্তব্য এলাকা: ${data.destination_area_id}` : '',
      data.travel_date ? `যাত্রার তারিখ: ${data.travel_date}` : '',
      data.travel_time ? `যাত্রার সময়: ${data.travel_time}` : '',
      data.passenger_count ? `যাত্রী: ${data.passenger_count}` : '',
      data.trip_duration ? `সময়কাল: ${data.trip_duration}` : '',
      data.budget ? `গ্রাহকের বাজেট: ৳${data.budget}` : '',
      data.notes ? `অতিরিক্ত তথ্য: ${data.notes}` : '',
    ].filter(Boolean).join('\n').slice(0, 2000);
    return {
      sourceType,
      sourceId: data.id,
      customerName: data.contact_name,
      customerPhone: data.contact_phone,
      serviceSlug: 'gari-auto-cng',
      requestReference: data.reference_code || data.id,
      notes: details,
    };
  }

  const { data, error } = await admin.client
    .from('vehicle_bookings')
    .select('id, reference_code, service_type, passenger_name, mobile_number, current_address, pickup_location, destination, passenger_count, requested_at, additional_info')
    .eq('id', sourceId)
    .maybeSingle();
  if (error) throw new Error(`যানবাহন বুকিং লোড করা যায়নি: ${error.message}`);
  if (!data) return null;
  const serviceName = data.service_type === 'car' ? 'গাড়ি' : data.service_type === 'auto' ? 'অটো' : 'CNG';
  return {
    sourceType,
    sourceId: data.id,
    customerName: data.passenger_name,
    customerPhone: data.mobile_number,
    serviceSlug: 'gari-auto-cng',
    requestReference: data.reference_code || data.id,
    notes: [
      `বুকিং: ${serviceName}`,
      data.current_address ? `বর্তমান ঠিকানা: ${data.current_address}` : '',
      `যাত্রাপথ: ${data.pickup_location} → ${data.destination}`,
      data.passenger_count ? `যাত্রী: ${data.passenger_count}` : '',
      data.requested_at ? `যাত্রার সময়: ${formatDateTime(data.requested_at)}` : '',
      data.additional_info ? `অতিরিক্ত তথ্য: ${data.additional_info}` : '',
    ].filter(Boolean).join('\n').slice(0, 2000),
  };
}

export async function fetchReceiptPaymentSummary(
  sourceType: ReceiptSourceType,
  sourceId: string
): Promise<{ previousPaidCents: number; recordedTotalCents: number | null }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sourceId)) {
    throw new Error('রিকোয়েস্টের পরিচয় সঠিক নয়।');
  }
  const admin = await getAdminDataClient();
  if (!admin) throw new Error('অ্যাডমিন অনুমতি যাচাই করা যায়নি।');
  const { data, error } = await admin.client
    .from('payment_receipts')
    .select('current_payment_amount, total_amount')
    .eq('source_type', sourceType)
    .eq('source_request_id', sourceId);
  if (error) throw new Error(`আগের পেমেন্টের তথ্য লোড করা যায়নি: ${error.message}`);
  const rows = data ?? [];
  let previousPaidCents = 0;
  let recordedTotalCents: number | null = null;
  for (const row of rows) {
    const paidCents = takaNumberToPaisa(row.current_payment_amount);
    const totalCents = takaNumberToPaisa(row.total_amount);
    if (paidCents === null || totalCents === null) {
      throw new Error('আগের পেমেন্টের অর্থ সঠিকভাবে পড়া যায়নি।');
    }
    previousPaidCents += paidCents;
    if (recordedTotalCents !== null && recordedTotalCents !== totalCents) {
      throw new Error('একই বুকিংয়ের আগের রসিদে মোট অর্থের অমিল পাওয়া গেছে।');
    }
    recordedTotalCents = totalCents;
  }
  return { previousPaidCents, recordedTotalCents };
}
