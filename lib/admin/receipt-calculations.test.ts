import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateReceiptFinancials,
  parseOptionalTakaToPaisa,
  parseTakaToPaisa,
  takaNumberToPaisa,
} from './receipt-calculations.ts';

test('parses exact taka amounts without floating point drift', () => {
  assert.equal(parseTakaToPaisa('0'), 0);
  assert.equal(parseTakaToPaisa('125.50'), 12550);
  assert.equal(parseTakaToPaisa('১,২৫০.৫০'), 125050);
  assert.equal(parseTakaToPaisa('৳ ১২,৫০০'), 1250000);
  assert.equal(parseTakaToPaisa('١٢٫٥٠'), 1250);
  assert.equal(parseTakaToPaisa('9999999999.99'), 999999999999);
  assert.equal(parseTakaToPaisa('1e3'), null);
  assert.equal(parseTakaToPaisa('-1'), null);
  assert.equal(parseTakaToPaisa('12.345'), null);
  assert.equal(parseOptionalTakaToPaisa('  '), 0);
  assert.equal(parseOptionalTakaToPaisa(undefined), 0);
  assert.equal(parseOptionalTakaToPaisa(null), 0);
  assert.equal(parseOptionalTakaToPaisa('বাংলা'), null);
  assert.equal(takaNumberToPaisa(19.99), 1999);
});

test('classifies a zero-payment booking as confirmed but unpaid', () => {
  assert.deepEqual(calculateReceiptFinancials(1000000, 0, 0), {
    previousPaidCents: 0,
    currentPaymentCents: 0,
    totalPaidCents: 0,
    dueCents: 1000000,
    receiptType: 'booking_confirmation',
    paymentStatus: 'unpaid',
  });
});

test('distinguishes advance, later partial, and final payments', () => {
  assert.equal(calculateReceiptFinancials(1000000, 0, 250000)?.receiptType, 'advance_payment');
  assert.equal(calculateReceiptFinancials(1000000, 0, 1000000)?.receiptType, 'full_payment');
  const partial = calculateReceiptFinancials(1000000, 250000, 300000);
  assert.equal(partial?.receiptType, 'partial_payment');
  assert.equal(partial?.totalPaidCents, 550000);
  assert.equal(partial?.dueCents, 450000);
  const full = calculateReceiptFinancials(1000000, 550000, 450000);
  assert.equal(full?.receiptType, 'full_payment');
  assert.equal(full?.paymentStatus, 'paid');
  assert.equal(full?.dueCents, 0);
});

test('rejects invalid totals and overpayments', () => {
  assert.equal(calculateReceiptFinancials(0, 0, 0), null);
  assert.equal(calculateReceiptFinancials(1000, -1, 0), null);
  assert.equal(calculateReceiptFinancials(1000, 500, 501), null);
  assert.equal(calculateReceiptFinancials(1000, 1001, 0), null);
});
