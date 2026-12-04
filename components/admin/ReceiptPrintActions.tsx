'use client';

import { useState } from 'react';
import { Download, Image as ImageIcon, LoaderCircle, Printer } from 'lucide-react';

type ExportKind = 'pdf' | 'png' | null;

function sanitizedFilename(receiptId: string, extension: 'pdf' | 'png'): string {
  const safeId = receiptId
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `Mymensingh-Sheba-Roshid-${safeId || 'receipt'}.${extension}`;
}

function triggerDownload(blob: Blob, filename: string) {
  if (blob.size < 100) throw new Error('ফাইলটি তৈরি হয়েছে কিন্তু ডেটা নেই।');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function captureReceipt(compact = false): Promise<HTMLCanvasElement> {
  await document.fonts?.ready;

  const element = document.getElementById('mymensingh-sheba-receipt');
  if (!element) throw new Error('রসিদের কনটেন্ট পাওয়া যায়নি। পেজটি রিফ্রেশ করুন।');

  const [{ default: html2canvas }] = await Promise.all([
    import('html2canvas'),
  ]);

  const previous = {
    width: element.style.width,
    maxWidth: element.style.maxWidth,
    boxShadow: element.style.boxShadow,
  };
  element.style.width = '820px';
  element.style.maxWidth = '820px';
  element.style.boxShadow = 'none';

  try {
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    const canvas = await html2canvas(element, {
      scale: 3,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      width: 820,
      windowWidth: 820,
      scrollX: 0,
      scrollY: -window.scrollY,
      onclone: compact
        ? (clonedDocument) => {
            const clonedReceipt = clonedDocument.getElementById('mymensingh-sheba-receipt');
            clonedReceipt?.classList.add('receipt-export-compact');
          }
        : undefined,
    });
    if (!canvas.width || !canvas.height) throw new Error('রসিদের ছবি তৈরি করা যায়নি।');
    return canvas;
  } finally {
    element.style.width = previous.width;
    element.style.maxWidth = previous.maxWidth;
    element.style.boxShadow = previous.boxShadow;
  }
}

function printReceipt() {
  const element = document.getElementById('mymensingh-sheba-receipt');
  if (!element) return;
  const previous = {
    width: element.style.width,
    maxWidth: element.style.maxWidth,
    scale: element.style.getPropertyValue('--receipt-print-scale'),
  };
  element.style.width = '794px';
  element.style.maxWidth = '794px';
  const scale = Math.min(1, 1120 / element.scrollHeight);
  element.style.setProperty('--receipt-print-scale', String(scale));
  const cleanup = () => {
    document.body.classList.remove('receipt-print-mode');
    element.style.width = previous.width;
    element.style.maxWidth = previous.maxWidth;
    if (previous.scale) element.style.setProperty('--receipt-print-scale', previous.scale);
    else element.style.removeProperty('--receipt-print-scale');
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  document.body.classList.add('receipt-print-mode');
  try {
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

export default function ReceiptPrintActions() {
  const [busy, setBusy] = useState<ExportKind>(null);
  const [error, setError] = useState('');

  const downloadPdf = async () => {
    if (busy) return;
    setBusy('pdf');
    setError('');
    try {
      const element = document.getElementById('mymensingh-sheba-receipt');
      const receiptId = element?.dataset.receiptId?.trim() || 'receipt';
      const canvas = await captureReceipt(true);
      const [{ jsPDF }] = await Promise.all([import('jspdf')]);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const pageWidth = 210;
      const pageHeight = 297;
      const imageData = canvas.toDataURL('image/jpeg', 0.98);
      if (!imageData || imageData.length < 100) throw new Error('PDF-এর ছবি তৈরি করা যায়নি।');
      const scale = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
      const renderedWidth = canvas.width * scale;
      const renderedHeight = canvas.height * scale;
      const x = (pageWidth - renderedWidth) / 2;
      const y = (pageHeight - renderedHeight) / 2;
      pdf.addImage(imageData, 'JPEG', x, y, renderedWidth, renderedHeight, undefined, 'FAST');
      if (pdf.getNumberOfPages() !== 1) throw new Error('রসিদটি একটি A4 পৃষ্ঠায় ফিট করা যায়নি।');
      pdf.save(sanitizedFilename(receiptId, 'pdf'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'PDF ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(null);
    }
  };

  const downloadPng = async () => {
    if (busy) return;
    setBusy('png');
    setError('');
    try {
      const element = document.getElementById('mymensingh-sheba-receipt');
      const receiptId = element?.dataset.receiptId?.trim() || 'receipt';
      const canvas = await captureReceipt();
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (value) => value ? resolve(value) : reject(new Error('PNG ফাইল তৈরি করা যায়নি।')),
          'image/png',
          1
        );
      });
      triggerDownload(blob, sanitizedFilename(receiptId, 'png'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'PNG ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="receipt-screen-actions flex w-full flex-col items-stretch gap-2 sm:w-auto sm:items-end">
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:justify-end">
        <button
          type="button"
          onClick={() => void downloadPdf()}
          disabled={busy !== null}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-900 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === 'pdf' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          {busy === 'pdf' ? 'PDF তৈরি হচ্ছে…' : 'PDF ডাউনলোড'}
        </button>
        <button
          type="button"
          onClick={() => void downloadPng()}
          disabled={busy !== null}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-admin-border bg-white px-4 text-sm font-semibold text-admin-text hover:bg-admin-page disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === 'png' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImageIcon className="h-4 w-4" aria-hidden="true" />}
          {busy === 'png' ? 'ছবি তৈরি হচ্ছে…' : 'ছবি ডাউনলোড (PNG)'}
        </button>
        <button
          type="button"
          onClick={printReceipt}
          disabled={busy !== null}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-admin-border bg-white px-4 text-sm font-semibold text-admin-text hover:bg-admin-page disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Printer className="h-4 w-4" aria-hidden="true" /> প্রিন্ট
        </button>
      </div>
      {error && (
        <p role="alert" className="max-w-md rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-right text-xs font-semibold text-rose-800">
          {error}
        </p>
      )}
    </div>
  );
}
