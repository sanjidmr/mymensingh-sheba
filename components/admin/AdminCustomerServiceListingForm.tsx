'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Trash2 } from 'lucide-react';
import LocationSelectInput from '@/components/LocationSelectInput';
import { PageHeader, Panel } from '@/components/admin/PageHeader';
import { saveServiceListing } from '@/app/admin/actions/service-listings';
import { uploadSiteImage } from '@/lib/admin/upload-site-image';
import type { AdminServiceListingRow } from '@/lib/admin/queries';
import { createAreaSource, getAllMCCAreas } from '@/lib/locations';
import { isValidBDPhone } from '@/lib/phone';
import type { ServiceCategory, ServiceListingInput } from '@/lib/catalog-types';

const LABEL: Record<'electrician' | 'plumber' | 'ac_repair' | 'fridge_repair' | 'home_moving', string> = {
  electrician: 'ইলেকট্রিশিয়ান', plumber: 'প্লাম্বার', ac_repair: 'AC মেরামত',
  fridge_repair: 'ফ্রিজ মেরামত', home_moving: 'বাসা পাল্টানো',
};
const inputClass = 'min-h-11 w-full rounded-md border border-admin-border bg-white px-3 text-sm text-admin-text';
const areas = getAllMCCAreas({ activeOnly: true });

export default function AdminCustomerServiceListingForm({
  category,
  listing,
}: {
  category: keyof typeof LABEL;
  listing?: AdminServiceListingRow;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(listing?.title_bn ?? '');
  const [serviceTitle, setServiceTitle] = useState(listing?.subtitle_bn ?? '');
  const [description, setDescription] = useState(listing?.description_bn ?? '');
  const [phone, setPhone] = useState(listing?.contact_phone_public ?? '');
  const [contactName, setContactName] = useState(listing?.operator_bn ?? '');
  const [address, setAddress] = useState(listing?.address_bn ?? '');
  const [coverage, setCoverage] = useState(listing?.destination_bn ?? '');
  const [offered, setOffered] = useState(listing?.tags.join(', ') ?? '');
  const [images, setImages] = useState<string[]>(() => {
    const saved = listing?.photos?.length ? listing.photos : [listing?.image_url ?? ''];
    return saved.filter(Boolean) as string[];
  });
  const [area, setArea] = useState('');
  const [areaIds, setAreaIds] = useState(listing?.area_ids ?? []);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const isMoving = category === 'home_moving';

  const upload = async (files: File[]) => {
    if (!files.length) return;
    if (images.length + files.length > 4) {
      setError('সর্বোচ্চ ৪টি ছবি যোগ করা যাবে।');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const result = await uploadSiteImage(file, `service/${category}`);
        uploaded.push(result.url);
      }
      setImages((current) => [...current, ...uploaded]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || uploading) return;
    if (!areaIds.length) {
      setError('অন্তত একটি সেবা এলাকা বেছে নিন।');
      return;
    }
    if (!images.length) {
      setError('সেবা বা প্রোফাইলের ছবি যোগ করুন।');
      return;
    }
    if (!isValidBDPhone(phone)) {
      setError('সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।');
      return;
    }
    const slug = listing?.slug ?? `${category}-${Date.now().toString(36)}`;
    const tags = offered.split(/[,;\n]/).map((tag) => tag.trim()).filter(Boolean);
    const input: ServiceListingInput = {
      category,
      slug,
      titleBn: title.trim(),
      subtitleBn: serviceTitle.trim(),
      summaryBn: '',
      descriptionBn: description.trim(),
      imageUrl: images[0],
      logoUrl: '',
      areaIds,
      tags,
      photos: images,
      operatorBn: contactName.trim(),
      addressBn: address.trim(),
      destinationBn: coverage.trim(),
      contactPhonePublic: phone.trim(),
      isActive: listing?.is_active ?? true,
      isFeatured: listing?.is_featured ?? false,
    };
    setBusy(true);
    const result = await saveServiceListing(category as ServiceCategory, input, listing?.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(`/admin/directories/${category}`);
    router.refresh();
  };

  return (
    <>
      <PageHeader title={`${listing ? 'তালিকা সম্পাদনা' : 'নতুন তালিকা'} · ${LABEL[category]}`} breadcrumb={{ href: `/admin/directories/${category}`, label: `${LABEL[category]} তালিকা` }} />
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <Panel title="প্রোফাইল ও সেবা">
          <div className="grid gap-4 sm:grid-cols-2">
            <>
                <label className="block text-xs font-semibold text-admin-text">প্রদানকারী / প্রতিষ্ঠানের নাম
                  <input required minLength={2} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className={`${inputClass} mt-1`} />
                </label>
                <label className="block text-xs font-semibold text-admin-text">{isMoving ? 'সেবা (ঐচ্ছিক)' : 'সেবা শিরোনাম / মেরামত বিভাগ'}
                  <input required={!isMoving} value={serviceTitle} onChange={(event) => setServiceTitle(event.target.value)} className={`${inputClass} mt-1`} />
                </label>
                <label className="block text-xs font-semibold text-admin-text sm:col-span-2">{isMoving ? 'যে স্থানান্তর সেবা দেন (কমা দিয়ে আলাদা করুন)' : 'যে কাজগুলো করেন (কমা দিয়ে আলাদা করুন)'}
                  <input required value={offered} onChange={(event) => setOffered(event.target.value)} className={`${inputClass} mt-1`} />
                </label>
                <label className="block text-xs font-semibold text-admin-text">ঠিকানা (ঐচ্ছিক)
                  <input value={address} onChange={(event) => setAddress(event.target.value)} className={`${inputClass} mt-1`} />
                </label>
                {isMoving && <label className="block text-xs font-semibold text-admin-text">যোগাযোগ ব্যক্তির নাম
                  <input value={contactName} onChange={(event) => setContactName(event.target.value)} className={`${inputClass} mt-1`} />
                </label>}
                {isMoving && <label className="block text-xs font-semibold text-admin-text">কভারেজ এলাকা
                  <input required value={coverage} onChange={(event) => setCoverage(event.target.value)} className={`${inputClass} mt-1`} />
                </label>}
                <label className="block text-xs font-semibold text-admin-text">পাবলিক যোগাযোগ নম্বর
                  <input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className={`${inputClass} mt-1`} />
                </label>
                <label className="block text-xs font-semibold text-admin-text sm:col-span-2">অতিরিক্ত বিবরণ
                  <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} mt-1 min-h-24 py-2`} />
                </label>
            </>
            <div className="block text-xs font-semibold text-admin-text sm:col-span-2">প্রোফাইল / সেবার ছবি
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {images.map((url, index) => (
                  <div key={`${url}-${index}`} className="relative aspect-[4/3] overflow-hidden rounded-md border border-admin-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`ছবি ${index + 1}`} className="h-full w-full object-cover" />
                    <button type="button" onClick={() => setImages((current) => current.filter((_, item) => item !== index))} aria-label="ছবি সরান" className="absolute right-1 top-1 rounded-full bg-white p-1 text-rose-700"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                {images.length < 4 && <input multiple type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={(event) => { void upload(Array.from(event.target.files ?? [])); event.target.value = ''; }} className={`${inputClass} py-2`} />}
              </div>
              <span className="mt-1 block text-xs font-normal text-admin-muted">সর্বোচ্চ ৪টি ছবি, JPG / PNG / WebP / AVIF।</span>
            </div>
          </div>
        </Panel>
        <Panel title="সেবা এলাকা">
          <div className="flex gap-2">
            <LocationSelectInput id="admin-customer-listing-area" value={area} onChange={(value) => setArea(value ?? '')} placeholder="এলাকা বেছে নিন" source={createAreaSource(areas)} size="sm" />
            <button type="button" disabled={!area || areaIds.includes(area)} onClick={() => { setAreaIds((current) => [...current, area]); setArea(''); }} className="min-h-11 rounded-md border border-admin-border px-3 text-sm font-bold disabled:opacity-50">যোগ</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">{areaIds.map((id) => <button key={id} type="button" onClick={() => setAreaIds((current) => current.filter((item) => item !== id))} className="rounded-full bg-admin-page px-3 py-1 text-xs">{areas.find((item) => item.id === id)?.nameBn ?? id} ×</button>)}</div>
        </Panel>
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <button type="submit" disabled={busy || uploading} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-admin-navy px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-admin-navy/90 disabled:opacity-60 sm:w-auto">
          {(busy || uploading) && <Loader2 className="h-4 w-4 animate-spin" />}তালিকা সংরক্ষণ
        </button>
      </form>
    </>
  );
}
