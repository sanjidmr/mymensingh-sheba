'use server';

import { revalidatePath } from 'next/cache';
import { LAUNCH_SERVICES } from '@/lib/services-data';
import { requireAdminAction, toActionError } from '@/lib/admin/actions';
import type { ReceiptSourceType } from '@/lib/admin/receipts';
import { parseOptionalTakaToPaisa, parseTakaToPaisa } from '@/lib/admin/receipt-calculations';

const LEGACY_SERVICE_LABELS: Record<string, string> = {
  'basha-paltano': 'বাসা পাল্টানো',
  'kajer-bua': 'কাজের বুয়া',
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ReceiptInput {
  idempotencyKey: string;
  sourceType: ReceiptSourceType | 'manual' | '';
  sourceId: string;
  customerName: string;
  customerPhone: string;
  serviceSlug: string;
  requestReference: string;
  totalAmount: string;
  currentPaymentAmount?: string | null;
  paymentMethod?: string;
  transactionReference?: string;
  notes: string;
}

export type CreateReceiptResult =
  | { ok: true; receiptId: string; alreadyExists: boolean; message: string }
  | { ok: false; error: string };

function serviceName(slug: string): string | null {
  return LAUNCH_SERVICES.find((service) => service.slug === slug)?.nameBn
    ?? LEGACY_SERVICE_LABELS[slug]
    ?? null;
}

function validInput(input: ReceiptInput): string | null {
  if (!input || typeof input !== 'object') return 'রসিদের তথ্য সঠিক নয়।';
  if (!UUID_PATTERN.test(input.idempotencyKey)) return 'রসিদ অনুরোধের পরিচয় সঠিক নয়। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।';
  if (input.sourceId && !UUID_PATTERN.test(input.sourceId)) return 'রিকোয়েস্ট রেফারেন্স সঠিক নয়।';
  if (!input.sourceId && input.sourceType && input.sourceType !== 'manual') return 'রিকোয়েস্টের ধরন সঠিক নয়।';
  if (input.sourceId && !['service_request', 'vehicle_request', 'vehicle_booking'].includes(input.sourceType)) {
    return 'রিকোয়েস্টের ধরন সঠিক নয়।';
  }
  if (!serviceName(input.serviceSlug)) return 'ওয়েবসাইটের তালিকা থেকে একটি সেবা নির্বাচন করুন।';
  if (typeof input.customerName !== 'string' || input.customerName.trim().length < 1 || input.customerName.trim().length > 200) {
    return 'গ্রাহকের নাম ১ থেকে ২০০ অক্ষরের মধ্যে লিখুন।';
  }
  if (typeof input.customerPhone !== 'string' || input.customerPhone.trim().length < 6 || input.customerPhone.trim().length > 32) {
    return 'গ্রাহকের ফোন নম্বর সঠিকভাবে লিখুন।';
  }
  if (typeof input.requestReference !== 'string' || input.requestReference.trim().length > 200) {
    return 'বুকিং / রিকোয়েস্ট রেফারেন্স সর্বোচ্চ ২০০ অক্ষরের মধ্যে লিখুন।';
  }
  if (input.paymentMethod != null && typeof input.paymentMethod !== 'string') {
    return 'পেমেন্টের মাধ্যমের তথ্য সঠিক নয়।';
  }
  if (input.transactionReference != null && typeof input.transactionReference !== 'string') {
    return 'লেনদেন রেফারেন্সের তথ্য সঠিক নয়।';
  }
  if (typeof input.notes !== 'string' || input.notes.trim().length > 2000) {
    return 'অতিরিক্ত নোট সর্বোচ্চ ২০০০ অক্ষরের মধ্যে লিখুন।';
  }
  const total = parseTakaToPaisa(input.totalAmount);
  const payment = parseOptionalTakaToPaisa(input.currentPaymentAmount);
  if (total === null) return 'মোট অর্থে বাংলা/ইংরেজি সংখ্যা লিখুন; হাজারের কমা ব্যবহার করা যাবে, দশমিক হলে সর্বোচ্চ ২ ঘর দিন।';
  if (total <= 0) return 'মোট অর্থ ০-এর বেশি লিখুন।';
  if (payment === null) return 'বর্তমান পেমেন্টে বাংলা/ইংরেজি সংখ্যা লিখুন; দশমিক হলে সর্বোচ্চ ২ ঘর দিন।';
  if (payment > total) return 'বর্তমান পেমেন্ট মোট অর্থের চেয়ে বেশি হতে পারবে না।';
  return null;
}

export async function createPaymentReceipt(input: ReceiptInput): Promise<CreateReceiptResult> {
  const context = await requireAdminAction();
  if (!context.ok) return context;

  const validationError = validInput(input);
  if (validationError) return { ok: false, error: validationError };

  const { client, userId } = context;
  const selectedServiceName = serviceName(input.serviceSlug);
  const totalCents = parseTakaToPaisa(input.totalAmount);
  const paymentCents = parseOptionalTakaToPaisa(input.currentPaymentAmount);
  const paymentMethod = typeof input.paymentMethod === 'string' ? input.paymentMethod.trim() : '';
  const transactionReference = typeof input.transactionReference === 'string' ? input.transactionReference.trim() : '';
  if (!selectedServiceName || totalCents === null || paymentCents === null) {
    return { ok: false, error: 'সেবা বা অর্থের পরিমাণ সঠিক নয়।' };
  }
  let customerName = input.customerName.trim();
  let customerPhone = input.customerPhone.trim();
  let serviceSlug = input.serviceSlug;
  let serviceLabel = selectedServiceName;
  let requestReference = input.requestReference.trim();

  if (input.sourceId && input.sourceType === 'service_request') {
    const { data: request, error } = await client
      .from('service_requests')
      .select('id, reference_code, service_slug, service_type, contact_name, contact_phone')
      .eq('id', input.sourceId)
      .maybeSingle();
    if (error) return { ok: false, error: `রিকোয়েস্ট যাচাই করা যায়নি: ${toActionError(error)}` };
    if (!request) return { ok: false, error: 'মূল সার্ভিস রিকোয়েস্টটি আর পাওয়া যাচ্ছে না।' };
    const requestServiceLabel = serviceName(request.service_slug);
    if (!requestServiceLabel) return { ok: false, error: 'এই রিকোয়েস্টের সেবাটি রসিদের জন্য সমর্থিত নয়।' };

    customerName = request.contact_name;
    customerPhone = request.contact_phone;
    serviceSlug = request.service_slug;
    serviceLabel = request.service_type?.trim()
      ? `${requestServiceLabel} · ${request.service_type.trim()}`
      : requestServiceLabel;
    requestReference = requestReference || request.reference_code || request.id;
  } else if (input.sourceId && input.sourceType === 'vehicle_request') {
    const { data: request, error } = await client
      .from('vehicle_requests')
      .select('id, reference_code, vehicle_kind, vehicle_name, contact_name, contact_phone')
      .eq('id', input.sourceId)
      .maybeSingle();
    if (error) return { ok: false, error: `গাড়ি রিকোয়েস্ট যাচাই করা যায়নি: ${toActionError(error)}` };
    if (!request) return { ok: false, error: 'মূল গাড়ি রিকোয়েস্টটি আর পাওয়া যাচ্ছে না।' };
    customerName = request.contact_name;
    customerPhone = request.contact_phone;
    serviceSlug = 'gari-auto-cng';
    serviceLabel = request.vehicle_name || request.vehicle_kind || 'গাড়ি ভাড়া';
    requestReference = requestReference || request.reference_code || request.id;
  } else if (input.sourceId && input.sourceType === 'vehicle_booking') {
    const { data: booking, error } = await client
      .from('vehicle_bookings')
      .select('id, reference_code, service_type, passenger_name, mobile_number')
      .eq('id', input.sourceId)
      .maybeSingle();
    if (error) return { ok: false, error: `যানবাহন বুকিং যাচাই করা যায়নি: ${toActionError(error)}` };
    if (!booking) return { ok: false, error: 'মূল যানবাহন বুকিংটি আর পাওয়া যাচ্ছে না।' };
    customerName = booking.passenger_name;
    customerPhone = booking.mobile_number;
    serviceSlug = 'gari-auto-cng';
    const vehicleName = booking.service_type === 'car' ? 'গাড়ি' : booking.service_type === 'auto' ? 'অটো' : 'CNG';
    serviceLabel = `${vehicleName} বুকিং`;
    requestReference = requestReference || booking.reference_code || booking.id;
  }

  if (customerName.trim().length < 1 || customerName.trim().length > 200 ||
      customerPhone.trim().length < 6 || customerPhone.trim().length > 32 ||
      serviceLabel.trim().length < 1 || serviceLabel.trim().length > 200) {
    return { ok: false, error: 'মূল বুকিংয়ের গ্রাহক বা সেবার তথ্য রসিদের জন্য সঠিক নয়।' };
  }
  const { data, error } = await client.rpc('create_admin_payment_receipt', {
    p_idempotency_key: input.idempotencyKey,
    p_source_type: input.sourceId ? input.sourceType : 'manual',
    p_source_id: input.sourceId || null,
    p_request_reference: requestReference,
    p_customer_name: customerName,
    p_customer_phone: customerPhone,
    p_service_slug: serviceSlug,
    p_service_name: serviceLabel,
    p_total_amount: totalCents / 100,
    p_current_payment_amount: paymentCents / 100,
    p_payment_method: paymentMethod || null,
    p_transaction_reference: transactionReference || null,
    p_notes: input.notes.trim(),
    p_created_by: userId,
  });
  if (error) return { ok: false, error: toActionError(error) };
  const receipt = data?.[0];
  if (!receipt) return { ok: false, error: 'রসিদ সংরক্ষণ সম্পন্ন হয়েছে কি না নিশ্চিত করা যায়নি। ইতিহাস পেজে যাচাই করুন।' };

  revalidatePath('/admin/receipts');
  revalidatePath('/admin/requests');
  revalidatePath('/admin/tutor-requests');
  revalidatePath('/admin/vehicle-requests');
  return {
    ok: true,
    receiptId: receipt.receipt_uuid,
    alreadyExists: receipt.was_duplicate,
    message: receipt.was_duplicate ? 'এই জমার জন্য রসিদটি আগেই তৈরি হয়েছে।' : 'রসিদ নিরাপদে সংরক্ষণ হয়েছে।',
  };
}
