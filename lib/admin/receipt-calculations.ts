export type ReceiptType =
  | 'booking_confirmation'
  | 'advance_payment'
  | 'partial_payment'
  | 'full_payment';

export type ReceiptPaymentStatus = 'paid' | 'partially_paid' | 'unpaid';

export interface ReceiptFinancials {
  previousPaidCents: number;
  currentPaymentCents: number;
  totalPaidCents: number;
  dueCents: number;
  receiptType: ReceiptType;
  paymentStatus: ReceiptPaymentStatus;
}

const MAX_AMOUNT_CENTS = 999_999_999_999;

export function parseTakaToPaisa(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const normalized = value
    .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/٫/g, '.')
    .replace(/[,\s\u00a0\u202f৳]/g, '');
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(paisa) && paisa <= MAX_AMOUNT_CENTS ? paisa : null;
}

export function parseOptionalTakaToPaisa(value: unknown): number | null {
  if (value === null || value === undefined) return 0;
  if (typeof value !== 'string') return null;
  return value.trim() === '' ? 0 : parseTakaToPaisa(value);
}

export function takaNumberToPaisa(value: number): number | null {
  if (!Number.isFinite(value) || value < 0 || value > 9_999_999_999.99) return null;
  const paisa = Math.round(value * 100);
  return Number.isSafeInteger(paisa) && Math.abs(value * 100 - paisa) < 0.0001 ? paisa : null;
}

export function calculateReceiptFinancials(
  totalCents: number,
  previousPaidCents: number,
  currentPaymentCents: number
): ReceiptFinancials | null {
  if (
    !Number.isSafeInteger(totalCents) || totalCents <= 0 || totalCents > MAX_AMOUNT_CENTS ||
    !Number.isSafeInteger(previousPaidCents) || previousPaidCents < 0 ||
    !Number.isSafeInteger(currentPaymentCents) || currentPaymentCents < 0
  ) return null;

  const totalPaidCents = previousPaidCents + currentPaymentCents;
  if (totalPaidCents > totalCents || !Number.isSafeInteger(totalPaidCents)) return null;

  const receiptType: ReceiptType = currentPaymentCents === 0
    ? 'booking_confirmation'
    : totalPaidCents === totalCents
      ? 'full_payment'
      : previousPaidCents === 0
        ? 'advance_payment'
        : 'partial_payment';
  const paymentStatus: ReceiptPaymentStatus = totalPaidCents === totalCents
    ? 'paid'
    : totalPaidCents > 0
      ? 'partially_paid'
      : 'unpaid';

  return {
    previousPaidCents,
    currentPaymentCents,
    totalPaidCents,
    dueCents: totalCents - totalPaidCents,
    receiptType,
    paymentStatus,
  };
}
