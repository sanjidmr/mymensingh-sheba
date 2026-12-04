'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/admin/ToastProvider';
import { saveEmergencyContact, type EmergencyContactFormData } from '@/app/admin/actions/emergency-contacts';
import type { AdminEmergencyContactRow } from '@/lib/admin/queries';
import type { EmergencyService } from '@/lib/catalog-types';

const SERVICES: { value: EmergencyService; label: string }[] = [
  { value: 'police', label: 'পুলিশ' },
  { value: 'ambulance', label: 'অ্যাম্বুলেন্স' },
];

const EMPTY_FORM: EmergencyContactFormData = {
  service: 'police',
  nameBn: '',
  organizationBn: '',
  areaId: '',
  addressBn: '',
  phone: '',
  sourceNote: '',
  sortOrder: 0,
};

function isActiveService(value: string): value is EmergencyService {
  return value === 'police' || value === 'ambulance';
}

export default function EmergencyContactEditor({
  contact,
}: {
  contact?: AdminEmergencyContactRow;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<EmergencyContactFormData>(() =>
    contact
      ? {
          service: isActiveService(contact.service) ? contact.service : EMPTY_FORM.service,
          nameBn: contact.name_bn,
          organizationBn: contact.organization_bn ?? '',
          areaId: contact.area_id ?? '',
          addressBn: contact.address_bn ?? '',
          phone: contact.phone,
          sourceNote: contact.source_note ?? '',
          sortOrder: contact.sort_order,
        }
      : EMPTY_FORM
  );

  const update = <K extends keyof EmergencyContactFormData>(
    key: K,
    value: EmergencyContactFormData[K]
  ) => setForm((previous) => ({ ...previous, [key]: value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await saveEmergencyContact(contact?.id ?? null, {
        service: form.service,
        nameBn: form.nameBn,
        organizationBn: form.organizationBn,
        areaId: form.areaId,
        addressBn: form.addressBn,
        phone: form.phone,
        sourceNote: form.sourceNote,
        sortOrder: form.sortOrder,
      });
      if (!result.ok) {
        notify('error', 'সংরক্ষণ ব্যর্থ হয়েছে', result.error);
        return;
      }
      notify('success', result.message ?? 'সংরক্ষিত হয়েছে।');
      setOpen(false);
      router.refresh();
    } catch (error) {
      notify('error', 'সংরক্ষণ ব্যর্থ হয়েছে', error instanceof Error ? error.message : 'আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {contact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="জরুরি যোগাযোগ সম্পাদনা"
          title="সম্পাদনা"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-admin-border text-admin-muted hover:bg-admin-page hover:text-admin-navy"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : (
        <Button
          size="sm"
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setOpen(true)}
        >
          যোগাযোগ যোগ করুন
        </Button>
      )}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-contact-title"
            className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="emergency-contact-title" className="text-base font-bold text-ink-900">
                {contact ? 'জরুরি যোগাযোগ সম্পাদনা' : 'জরুরি যোগাযোগ যোগ করুন'}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-500 hover:bg-mist-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-ink-700">
                সেবার নাম
                <select
                  value={form.service}
                  onChange={(event) => update('service', event.target.value as EmergencyService)}
                  className="min-h-11 rounded-lg border border-brand-100 px-3 text-sm"
                >
                  {SERVICES.map((service) => (
                    <option key={service.value} value={service.value}>{service.label}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-ink-700">
                যোগাযোগের নাম
                <input
                  required
                  maxLength={120}
                  value={form.nameBn}
                  onChange={(event) => update('nameBn', event.target.value)}
                  className="min-h-11 rounded-lg border border-brand-100 px-3 text-sm"
                  placeholder="ব্যক্তি বা প্রতিষ্ঠানের নাম"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-ink-700 sm:col-span-2">
                প্রতিষ্ঠান (ঐচ্ছিক)
                <input
                  maxLength={160}
                  value={form.organizationBn}
                  onChange={(event) => update('organizationBn', event.target.value)}
                  className="min-h-11 rounded-lg border border-brand-100 px-3 text-sm"
                  placeholder="প্রতিষ্ঠানের নাম"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-ink-700">
                ফোন নম্বর
                <input required type="tel" maxLength={30} value={form.phone} onChange={(event) => update('phone', event.target.value)} className="min-h-11 rounded-lg border border-brand-100 px-3 text-sm" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-ink-700 sm:col-span-2">
                নম্বর যাচাইয়ের উৎস
                <input
                  required
                  maxLength={500}
                  value={form.sourceNote}
                  onChange={(event) => update('sourceNote', event.target.value)}
                  className="min-h-11 rounded-lg border border-brand-100 px-3 text-sm"
                  placeholder="নম্বরটি কোথা থেকে যাচাই করেছেন"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
                <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>বাতিল</Button>
                <Button type="submit" disabled={busy}>{busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ'}</Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
