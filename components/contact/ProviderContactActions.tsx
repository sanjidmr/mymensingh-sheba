'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MessageCircle, Phone, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { normalizePhone } from '@/lib/phone';
import { fetchProviderContact, type ProviderContactType } from '@/lib/provider-contact-service';
import { toBengaliDigits } from '@/lib/bengali-numerals';
import { trackProviderContact } from '@/lib/site-analytics';

function toE164(phone: string): string | null {
  const local = normalizePhone(phone);
  return local ? `+880${local.slice(1)}` : null;
}

function whatsappHref(phone: string, name: string): string {
  const digits = phone.replace(/^\+/, '');
  const message = `আসসালামু আলাইকুম ${name}। Mymensingh Sheba-তে আপনার সেবার তথ্য দেখেছি।`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export default function ProviderContactActions({
  providerType,
  providerId,
  displayPhone = false,
  compact = false,
}: {
  providerType: ProviderContactType;
  providerId: string;
  displayPhone?: boolean;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const [phone, setPhone] = useState<string | null>(null);
  const [providerName, setProviderName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const actionInFlight = useRef(false);

  const resolveContact = useCallback(async () => {
    if (!user) throw new Error('যোগাযোগের জন্য লগইন করুন।');
    if (phone) return { phone, name: providerName };
    const contact = await fetchProviderContact(providerType, providerId);
    setPhone(contact.phone);
    setProviderName(contact.name);
    return contact;
  }, [phone, providerName, providerId, providerType, user]);

  const isLoading = loading || (displayPhone && Boolean(user) && !phone && !error);

  useEffect(() => {
    if (!displayPhone || !user) return;
    let active = true;
    fetchProviderContact(providerType, providerId)
      .then((contact) => {
        if (!active) return;
        setPhone(contact.phone);
        setProviderName(contact.name);
        setError('');
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'যোগাযোগের তথ্য লোড করা যায়নি।');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [displayPhone, providerId, providerType, user]);

  const openContact = async (kind: 'call' | 'whatsapp') => {
    if (isLoading || actionInFlight.current) return;
    actionInFlight.current = true;
    setLoading(true);
    setError('');
    const popup = kind === 'whatsapp' ? window.open('about:blank', '_blank') : null;
    if (popup) popup.opener = null;
    try {
      const contact = await resolveContact();
      const normalized = toE164(contact.phone);
      if (!normalized) throw new Error('সেবাদাতার ফোন নম্বরটি সঠিক নয়।');
      trackProviderContact(
        providerType === 'vehicle' ? 'service_listing' : 'home_tutor',
        providerId,
        kind
      );
      if (kind === 'call') {
        window.location.assign(`tel:${normalized}`);
      } else {
        const href = whatsappHref(normalized, contact.name);
        if (popup && !popup.closed) popup.location.href = href;
        else window.location.assign(href);
      }
    } catch (cause) {
      popup?.close();
      setError(cause instanceof Error ? cause.message : 'যোগাযোগ করা যাচ্ছে না। আবার চেষ্টা করুন।');
    } finally {
      actionInFlight.current = false;
      setLoading(false);
    }
  };

  const buttonClass = compact
    ? 'min-h-10 px-2.5 text-xs'
    : 'min-h-11 px-3 text-sm';

  return (
    <div className="space-y-2">
      {displayPhone && (
        <div className="rounded-lg border border-brand-100 bg-mist-50 px-3 py-2 text-sm">
          <span className="block text-[11px] font-semibold text-ink-500">ফোন নম্বর</span>
          {user && phone ? (
            <a href={`tel:${toE164(phone) ?? ''}`} className="font-extrabold text-brand-800">
              {toBengaliDigits(phone)}
            </a>
          ) : isLoading ? (
            <span className="text-xs text-ink-500">নম্বর লোড হচ্ছে…</span>
          ) : user ? (
            <span className="text-xs text-ink-500">নম্বর পাওয়া যায়নি</span>
          ) : (
            <Link href="/login" className="text-xs font-bold text-brand-700 underline">
              নম্বর দেখতে লগইন করুন
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void openContact('call')}
          disabled={isLoading}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-700 font-bold text-white hover:bg-brand-800 disabled:opacity-60 ${buttonClass}`}
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" aria-hidden="true" />}
          Call করুন
        </button>
        <button
          type="button"
          onClick={() => void openContact('whatsapp')}
          disabled={isLoading}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1F8A4C] font-bold text-white hover:bg-[#1a7542] disabled:opacity-60 ${buttonClass}`}
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          WhatsApp-এ মেসেজ দিন
        </button>
      </div>

      {!user && (
        <p className="text-center text-[11px] text-ink-500">
          যোগাযোগের তথ্য দেখতে <Link href="/login" className="font-bold text-brand-700 underline">লগইন করুন</Link>।
        </p>
      )}
      {error && <p role="alert" className="text-center text-xs font-medium text-rose-700">{error}</p>}
    </div>
  );
}
