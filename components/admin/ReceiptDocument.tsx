import Image from 'next/image';
import type { AdminPaymentReceipt } from '@/lib/admin/receipts';
import { formatDateTime } from '@/lib/admin/format';

function taka(amount: number): string {
  return `৳ ${amount.toLocaleString('bn-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const RECEIPT_TYPES: Record<AdminPaymentReceipt['receipt_type'], { english: string; bangla: string }> = {
  booking_confirmation: { english: 'BOOKING CONFIRMATION', bangla: 'বুকিং নিশ্চিতকরণ' },
  advance_payment: { english: 'ADVANCE PAYMENT RECEIPT', bangla: 'অগ্রিম পেমেন্ট রসিদ' },
  partial_payment: { english: 'PARTIAL PAYMENT RECEIPT', bangla: 'আংশিক পেমেন্ট রসিদ' },
  full_payment: { english: 'FULL PAYMENT RECEIPT', bangla: 'সম্পূর্ণ পেমেন্ট রসিদ' },
};

const PAYMENT_STATUS: Record<AdminPaymentReceipt['payment_status'], { label: string; tone: string }> = {
  paid: { label: 'PAID IN FULL · সম্পূর্ণ পরিশোধিত', tone: 'receipt-status-paid' },
  partially_paid: { label: 'PARTIALLY PAID · আংশিক পরিশোধিত', tone: 'receipt-status-partial' },
  unpaid: { label: 'BOOKING CONFIRMED · PAYMENT PENDING · বুকিং নিশ্চিত · পেমেন্ট বাকি', tone: 'receipt-status-unpaid' },
};

export default function ReceiptDocument({ receipt }: { receipt: AdminPaymentReceipt }) {
  const receiptType = RECEIPT_TYPES[receipt.receipt_type];
  const paymentStatus = PAYMENT_STATUS[receipt.payment_status];
  const requestReference = receipt.request_reference.trim();
  const paymentMethod = receipt.payment_method?.trim();
  const transactionReference = receipt.transaction_reference?.trim();

  return (
    <article
      id="mymensingh-sheba-receipt"
      data-receipt-id={receipt.receipt_id}
      className="receipt-print-page relative mx-auto w-full max-w-[820px] overflow-hidden border border-[#d7e2da] bg-white text-[#163b30] shadow-xl"
    >
      <div className="receipt-watermark" aria-hidden="true">ময়মনসিংহ সেবা</div>
      <div className="receipt-top-rule" aria-hidden="true"><span /><span /><span /></div>

      <header className="receipt-header relative z-10 overflow-hidden px-6 py-7 text-white sm:px-10 sm:py-9">
        <div className="receipt-header-geometry" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-3.5">
            <Image src="/logo.webp" alt="Mymensingh Sheba logo" width={66} height={66} priority className="h-[66px] w-[66px] rounded-full border border-white/50 bg-white object-contain p-1.5" />
            <div>
              <p className="font-serif text-2xl font-bold leading-tight sm:text-[28px]">ময়মনসিংহ সেবা</p>
              <p className="mt-1.5 text-xs font-semibold tracking-wide text-emerald-100/85">Digital Payment Receipt</p>
            </div>
          </div>
          <div className="ml-auto min-w-0 border-l-2 border-[#d46b5f] pl-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-100/80">Receipt number · রসিদ নম্বর</p>
            <p className="mt-1.5 break-all font-mono text-lg font-bold tracking-wide sm:text-xl">{receipt.receipt_id}</p>
          </div>
        </div>
        <div className="relative mt-7 grid gap-4 border-t border-white/20 pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-100/80">Transaction date &amp; time · Bangladesh</p>
            <p className="mt-1.5 text-base font-semibold">{formatDateTime(receipt.created_at)}</p>
          </div>
          <span className={`receipt-status ${paymentStatus.tone}`}>{paymentStatus.label}</span>
        </div>
      </header>

      <div className="receipt-body relative z-10 px-6 py-6 sm:px-10 sm:py-8">
        <section className="receipt-type-panel mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#446858]">{receiptType.english}</p>
          <h1 className="mt-1.5 text-xl font-bold text-[#153b30] sm:text-2xl">{receiptType.bangla}</h1>
        </section>

        <div className="grid gap-6 border-b border-[#e1e9e3] pb-6 sm:grid-cols-[1fr_auto]">
          <section>
            <p className="receipt-eyebrow">CUSTOMER · গ্রাহকের তথ্য</p>
            <h2 className="mt-2 text-xl font-bold text-[#153b30] sm:text-2xl">{receipt.customer_name}</h2>
            <p className="mt-1.5 text-base text-[#526b60]">{receipt.customer_phone}</p>
          </section>
          <section className="sm:min-w-52 sm:border-l sm:border-[#e1e9e3] sm:pl-6">
            <p className="receipt-eyebrow">SERVICE · সেবা</p>
            <p className="mt-2 text-lg font-semibold leading-relaxed text-[#153b30]">{receipt.service_name}</p>
            {requestReference && <p className="mt-2 break-all text-sm text-[#526b60]">Booking / Request reference · রেফারেন্স: {requestReference}</p>}
          </section>
        </div>

        <section className="py-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-base font-bold text-[#153b30] sm:text-lg">Payment breakdown · পেমেন্টের বিবরণ</h2>
            <span className="text-xs text-[#72857b]">Amount in Bangladeshi Taka (BDT)</span>
          </div>
          <div className="overflow-hidden rounded-lg border border-[#dce6df]">
            <div className="receipt-amount-row">
              <span>Total Service Amount <span className="block font-normal text-[#63786d]">মোট সার্ভিসের মূল্য</span></span>
              <strong>{taka(receipt.total_amount)}</strong>
            </div>
            {receipt.previous_paid_amount > 0 && (
              <div className="receipt-amount-row">
                <span>Previous Payments <span className="block font-normal text-[#63786d]">আগের পেমেন্ট</span></span>
                <strong>{taka(receipt.previous_paid_amount)}</strong>
              </div>
            )}
            <div className="receipt-amount-row">
              <span>Payment Received in This Transaction <span className="block font-normal text-[#63786d]">এই লেনদেনে গৃহীত অর্থ</span></span>
              <strong className="text-[#1f7054]">{taka(receipt.current_payment_amount)}</strong>
            </div>
            <div className="receipt-amount-row receipt-total-paid">
              <span>Total Amount Paid <span className="block font-normal text-emerald-100/80">সর্বমোট পরিশোধিত</span></span>
              <strong>{taka(receipt.total_paid_amount)}</strong>
            </div>
            <div className={`receipt-amount-row receipt-due ${receipt.due_amount === 0 ? 'receipt-due-paid' : ''}`}>
              <span>Remaining Due Amount <span className="block font-normal">অবশিষ্ট বকেয়া</span></span>
              <strong>{taka(receipt.due_amount)}</strong>
            </div>
          </div>
        </section>

        {(paymentMethod || transactionReference) && (
          <section className="mb-6 grid gap-4 rounded-lg border border-[#e1e9e3] bg-[#fbfcfb] p-4 sm:grid-cols-2">
            {paymentMethod && (
              <div>
                <p className="receipt-eyebrow">PAYMENT METHOD · পেমেন্টের মাধ্যম</p>
                <p className="mt-1.5 break-words text-base font-semibold text-[#294f40]">{paymentMethod}</p>
              </div>
            )}
            {transactionReference && (
              <div>
                <p className="receipt-eyebrow">TRANSACTION REFERENCE · লেনদেন রেফারেন্স</p>
                <p className="mt-1.5 break-all font-mono text-sm font-semibold text-[#294f40]">{transactionReference}</p>
              </div>
            )}
          </section>
        )}

        {receipt.notes.trim() && (
          <section className="mb-6 border-l-[3px] border-[#c65a50] bg-[#fbf8f6] px-4 py-3.5">
            <p className="receipt-eyebrow">ADDITIONAL NOTE · অতিরিক্ত নোট</p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#526b60]">{receipt.notes.trim()}</p>
          </section>
        )}

        <div className="grid gap-5 border-t border-[#e1e9e3] pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <p className="text-base font-bold text-[#153b30]">আপনার আস্থার জন্য ধন্যবাদ।</p>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#63786d]">
              ময়মনসিংহের প্রতিদিনের সেবায় পাশে থাকার জন্য কৃতজ্ঞ। এই রসিদটি আপনার লেনদেনের প্রমাণ হিসেবে সংরক্ষণ করুন।
            </p>
            <p className="mt-4 text-sm font-bold text-[#375c4e]">অনুমোদিত কর্তৃপক্ষ · Mymensingh Sheba</p>
          </div>
          <div className="receipt-verification">
            <span className="receipt-verification-mark" aria-hidden="true">✓</span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71847a]">Verification reference</p>
              <p className="mt-1 break-all font-mono text-xs font-bold tracking-[0.08em] text-[#315d4d]">{receipt.verification_reference}</p>
            </div>
          </div>
        </div>
      </div>
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#e1e9e3] bg-[#f7faf7] px-6 py-3.5 text-xs font-medium text-[#71847a] sm:px-10">
        <span>Mymensingh Sheba · Digital service, local trust</span>
        <span>Issued · {formatDateTime(receipt.created_at)} (Bangladesh time)</span>
      </footer>
    </article>
  );
}
