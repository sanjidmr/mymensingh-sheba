'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, ReceiptText, ShieldCheck } from 'lucide-react';
import { createPaymentReceipt } from '@/app/admin/actions/receipts';
import { safeUUID } from '@/lib/safe';
import type { ReceiptSourceType } from '@/lib/admin/receipts';
import { calculateReceiptFinancials, parseOptionalTakaToPaisa, parseTakaToPaisa } from '@/lib/admin/receipt-calculations';

export interface ReceiptServiceOption {
  slug: string;
  name: string;
}

export interface ReceiptPrefill {
  sourceType: ReceiptSourceType;
  sourceId: string;
  customerName: string;
  customerPhone: string;
  serviceSlug: string;
  requestReference: string;
  notes: string;
  previousPaidCents: number;
  recordedTotalCents: number | null;
}

function formatTaka(cents: number): string {
  return (cents / 100).toLocaleString('bn-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function ReceiptGeneratorForm({
  services,
  prefill,
}: {
  services: ReceiptServiceOption[];
  prefill: ReceiptPrefill | null;
}) {
  const router = useRouter();
  const [idempotencyKey] = useState(() => safeUUID());
  const [customerName, setCustomerName] = useState(prefill?.customerName ?? '');
  const [customerPhone, setCustomerPhone] = useState(prefill?.customerPhone ?? '');
  const [serviceSlug, setServiceSlug] = useState(prefill?.serviceSlug ?? services[0]?.slug ?? '');
  const [requestReference, setRequestReference] = useState(prefill?.requestReference ?? '');
  const [totalAmount, setTotalAmount] = useState(
    prefill?.recordedTotalCents !== null && prefill?.recordedTotalCents !== undefined
      ? (prefill.recordedTotalCents / 100).toFixed(2)
      : ''
  );
  const [currentPaymentAmount, setCurrentPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [notes, setNotes] = useState(prefill?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const totalCents = useMemo(() => parseTakaToPaisa(totalAmount), [totalAmount]);
  const currentPaymentCents = useMemo(() => parseOptionalTakaToPaisa(currentPaymentAmount), [currentPaymentAmount]);
  const previousPaidCents = prefill?.previousPaidCents ?? 0;
  const financials = totalCents !== null && currentPaymentCents !== null
    ? calculateReceiptFinancials(totalCents, previousPaidCents, currentPaymentCents)
    : null;
  const remainingDueCents = financials?.dueCents ?? 0;
  const requestBound = Boolean(prefill?.sourceId);
  const recordedTotal = prefill?.recordedTotalCents !== null && prefill?.recordedTotalCents !== undefined;
  const readyToSubmit = Boolean(financials && totalCents && currentPaymentCents !== null &&
    !(currentPaymentCents === 0 && previousPaidCents > 0));

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await createPaymentReceipt({
        idempotencyKey,
        sourceType: prefill?.sourceType ?? '',
        sourceId: prefill?.sourceId ?? '',
        customerName,
        customerPhone,
        serviceSlug,
        requestReference,
        totalAmount,
        currentPaymentAmount,
        paymentMethod,
        transactionReference,
        notes,
      });
      if (!result.ok) {
        setError(result.error);
        setBusy(false);
        return;
      }
      router.push(`/admin/receipts/${result.receiptId}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'রসিদ তৈরি করা যায়নি। আবার চেষ্টা করুন।');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-2xl border border-admin-border bg-white p-4 shadow-admin-card sm:p-6">
        <div className="mb-5 flex items-start gap-3 border-b border-admin-border pb-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-bold text-admin-text">রসিদের তথ্য</h2>
            <p className="mt-1 text-xs leading-relaxed text-admin-muted">
              {requestBound ? 'মূল রিকোয়েস্টের তথ্য ও আগের পেমেন্ট স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে। বর্তমান লেনদেনের পরিমাণ দিন।' : 'গ্রাহক, সেবা ও বর্তমান লেনদেনের তথ্য পূরণ করুন।'}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-admin-text">
            গ্রাহকের নাম <span className="text-rose-600">*</span>
            <input
              required
              maxLength={200}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              readOnly={requestBound}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border bg-white px-3 text-sm font-normal read-only:bg-stone-50"
              autoComplete="name"
            />
          </label>
          <label className="block text-sm font-semibold text-admin-text">
            ফোন নম্বর <span className="text-rose-600">*</span>
            <input
              required
              maxLength={32}
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              readOnly={requestBound}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border bg-white px-3 text-sm font-normal read-only:bg-stone-50"
              autoComplete="tel"
            />
          </label>
          <label className="block text-sm font-semibold text-admin-text">
            সেবা নির্বাচন <span className="text-rose-600">*</span>
            <select
              required
              value={serviceSlug}
              onChange={(event) => setServiceSlug(event.target.value)}
              disabled={requestBound}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border bg-white px-3 text-sm font-normal disabled:bg-stone-50"
            >
              {services.map((service) => <option key={service.slug} value={service.slug}>{service.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-admin-text">
            বুকিং / রিকোয়েস্ট রেফারেন্স
            <input
              maxLength={200}
              value={requestReference}
              onChange={(event) => setRequestReference(event.target.value)}
              readOnly={requestBound}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border bg-white px-3 text-sm font-normal read-only:bg-stone-50"
              placeholder="যেমন: MS-REQ-2026-001"
            />
          </label>
          <label className="block text-sm font-semibold text-admin-text">
            মোট সার্ভিসের মূল্য (৳) <span className="text-rose-600">*</span>
            <input
              required
              type="text"
              inputMode="decimal"
              value={totalAmount}
              onChange={(event) => setTotalAmount(event.target.value)}
              readOnly={recordedTotal}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border px-3 text-sm font-normal read-only:bg-stone-50"
              placeholder="যেমন: ১২,৫০০.৫০"
              autoComplete="off"
            />
          </label>
          <label className="block rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-sm font-semibold text-admin-text">
            বর্তমান পেমেন্ট / এই লেনদেনে গৃহীত অর্থ (৳)
            <span className="ml-1 font-normal text-admin-muted">(ঐচ্ছিক — পেমেন্ট না নিলে ফাঁকা রাখুন)</span>
            <input
              name="currentPaymentAmount"
              type="text"
              inputMode="decimal"
              value={currentPaymentAmount}
              onChange={(event) => setCurrentPaymentAmount(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-emerald-300 bg-white px-3 text-base font-normal"
              placeholder="যেমন: ২,০০০ বা ২০০০.৫০"
              autoComplete="off"
            />
            <span className="mt-1 block text-xs font-normal text-admin-muted">
              বাংলা বা ইংরেজি অঙ্ক লিখুন; দশমিক হলে সর্বোচ্চ ২ ঘর। ফাঁকা রাখলে বুকিং নিশ্চিতকরণ রসিদ হবে।
            </span>
          </label>
          <label className="block text-sm font-semibold text-admin-text">
            পেমেন্টের মাধ্যম <span className="font-normal text-admin-muted">(ঐচ্ছিক)</span>
            <input
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border px-3 text-sm font-normal"
              placeholder="যেমন: নগদ, বিকাশ, ব্যাংক"
            />
          </label>
          <label className="block text-sm font-semibold text-admin-text">
            লেনদেন রেফারেন্স <span className="font-normal text-admin-muted">(ঐচ্ছিক)</span>
            <input
              value={transactionReference}
              onChange={(event) => setTransactionReference(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-admin-border px-3 text-sm font-normal"
              placeholder="যাচাইকৃত ট্রানজ্যাকশন আইডি"
            />
          </label>
          <label className="block text-sm font-semibold text-admin-text sm:col-span-2">
            অতিরিক্ত নোট <span className="font-normal text-admin-muted">(ঐচ্ছিক)</span>
            <textarea
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-admin-border px-3 py-2.5 text-sm font-normal"
              placeholder="পেমেন্টের মাধ্যম বা কাজের সংক্ষিপ্ত বিবরণ"
            />
            <span className="mt-1 block text-right text-[11px] font-normal text-admin-muted">{notes.length.toLocaleString('bn-BD')} / ২০০০</span>
          </label>
        </div>

        {previousPaidCents > 0 && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-950">
            এই বুকিংয়ের আগের পেমেন্ট: <strong>৳ {formatTaka(previousPaidCents)}</strong>
            {recordedTotal && <span className="block text-xs text-emerald-800">আগের রসিদ ইস্যু হওয়ায় মোট সার্ভিসের মূল্য অপরিবর্তিত রাখা হয়েছে।</span>}
          </div>
        )}
        {totalAmount && currentPaymentAmount && !financials && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
            পেমেন্টের যোগফল মোট সার্ভিসের মূল্যের বেশি হতে পারবে না। পরিমাণ যাচাই করুন।
          </p>
        )}
        {previousPaidCents > 0 && currentPaymentCents === 0 && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
            আগের পেমেন্ট থাকায় নতুন রসিদের জন্য বর্তমান লেনদেনের অর্থ দিতে হবে।
          </p>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{error}</p>}
        <button
          type="submit"
          disabled={busy || !idempotencyKey || !readyToSubmit}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          রসিদ তৈরি করুন
        </button>
      </section>

      <aside className="h-fit overflow-hidden rounded-2xl border border-emerald-950/10 bg-[#123d31] text-white shadow-admin-card">
        <div className="relative overflow-hidden px-5 py-5">
          <span className="absolute -right-7 -top-10 h-32 w-32 rotate-45 border border-white/10" aria-hidden="true" />
          <span className="absolute -right-2 -top-3 h-24 w-24 rotate-45 border border-white/10" aria-hidden="true" />
          <div className="relative flex items-center gap-3">
            <Image src="/logo.webp" alt="" width={46} height={46} className="rounded-full bg-white object-contain p-1" />
            <div>
              <p className="font-bold">ময়মনসিংহ সেবা</p>
              <p className="mt-0.5 text-[11px] text-emerald-100/75">Digital Payment Receipt</p>
            </div>
          </div>
          <div className="relative mt-6 border-l-2 border-[#cc5b51] pl-3">
            <p className="text-xs text-emerald-100/70">পেমেন্টের পর বকেয়া</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              {financials ? `৳ ${formatTaka(remainingDueCents)}` : '৳ —'}
            </p>
          </div>
        </div>
        <div className="space-y-3 border-t border-white/10 bg-white/[0.04] px-5 py-4">
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-emerald-100/70">মোট মূল্য</span>
            <span>৳ {formatTaka(totalCents ?? 0)}</span>
          </div>
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-emerald-100/70">আগের পেমেন্ট</span>
            <span>৳ {formatTaka(previousPaidCents)}</span>
          </div>
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-emerald-100/70">এই লেনদেনে</span>
            <span>৳ {formatTaka(currentPaymentCents ?? 0)}</span>
          </div>
          <div className="flex justify-between gap-3 border-t border-white/10 pt-3 text-sm font-bold">
            <span className="text-emerald-100/70">মোট পরিশোধিত</span>
            <span>৳ {formatTaka(financials?.totalPaidCents ?? previousPaidCents)}</span>
          </div>
        </div>
        <div className="flex items-start gap-2.5 border-t border-white/10 px-5 py-4 text-xs leading-relaxed text-emerald-100/75">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-200" aria-hidden="true" />
          <p>সার্ভার প্রতিটি রসিদে নিরাপদ, অনন্য নম্বর তৈরি করবে। সংরক্ষণের পর রসিদের তথ্য পরিবর্তন করা যাবে না।</p>
        </div>
      </aside>
    </form>
  );
}
