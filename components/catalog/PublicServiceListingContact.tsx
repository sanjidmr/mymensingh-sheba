'use client';

import { useRef, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { fetchServiceListingForContact, normalizeBdPhone } from '@/lib/catalog-service';
import type { ServiceCategory, VehicleKind } from '@/lib/catalog-types';
import { trackProviderContact } from '@/lib/site-analytics';

export default function PublicServiceListingContact({
  category,
  slug,
  listingId,
  vehicleKind,
}: {
  category: ServiceCategory;
  slug: string;
  listingId: string;
  vehicleKind?: VehicleKind;
}) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const actionInFlight = useRef(false);

  const getPhone = async () => {
    const listing = await fetchServiceListingForContact(category, slug, vehicleKind);
    return normalizeBdPhone(listing?.contactPhonePublic ?? '');
  };

  const loadPhone = async () => {
    setError('');
    let number: string | null;
    try {
      number = await getPhone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'যোগাযোগের তথ্য পাওয়া যায়নি।');
      return '';
    }
    if (!number) {
      setError(category === 'vehicle' ? 'যোগাযোগ করতে লগইন করুন।' : 'যোগাযোগ নম্বর পাওয়া যায়নি।');
      return '';
    }
    setPhone(number);
    return number;
  };

  const openContact = async (kind: 'call' | 'whatsapp') => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    const popup = kind === 'whatsapp' ? window.open('about:blank', '_blank') : null;
    if (popup) popup.opener = null;
    try {
      const number = phone || await loadPhone();
      if (!number) {
        popup?.close();
        return;
      }
      trackProviderContact('service_listing', listingId, kind);
      if (kind === 'call') {
        window.location.href = `tel:${number}`;
      } else {
        const href = `https://wa.me/88${number.slice(1)}`;
        if (popup && !popup.closed) popup.location.href = href;
        else window.location.href = href;
      }
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => void openContact('call')} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-2 text-sm font-bold text-white disabled:opacity-60">
          <Phone className="h-4 w-4" />Call করুন
        </button>
        <button type="button" disabled={busy} onClick={() => void openContact('whatsapp')} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[#d9eadc] bg-[#f1f8f2] px-2 text-sm font-bold text-ink-800 hover:bg-[#eaf4ec] disabled:opacity-60">
          <MessageCircle className="h-4 w-4" />WhatsApp-এ মেসেজ দিন
        </button>
      </div>
      {error && <p role="status" className="text-xs text-rose-700">{error}</p>}
    </div>
  );
}
