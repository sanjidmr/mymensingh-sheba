'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Car, ImagePlus, Loader2, Trash2, Wrench } from 'lucide-react';
import LocationSelectInput from '@/components/LocationSelectInput';
import { createAreaSource, getAllMCCAreas } from '@/lib/locations';
import { useAuth } from '@/lib/auth-context';
import {
  createCustomerServiceListing,
  normalizeBdPhone,
  updateCustomerServiceListing,
  uploadServiceListingImage,
} from '@/lib/catalog-service';
import {
  customerServiceCategoryForListing,
  type CustomerListingCategory,
  type CustomerServiceListingInput,
  type ServiceListing,
} from '@/lib/catalog-types';

const LABEL: Record<CustomerListingCategory, string> = {
  coaching: 'কোচিং সেন্টার', wifi: 'WiFi', gari: 'গাড়ি', auto: 'অটো', cng: 'CNG',
  electrician: 'ইলেকট্রিশিয়ান', plumber: 'প্লাম্বার', ac_repair: 'AC মেরামত',
  fridge_repair: 'ফ্রিজ মেরামত', home_moving: 'বাসা পাল্টানো',
};
const VEHICLE_KINDS = ['gari', 'auto', 'cng'] as const;
const SERVICE_KINDS = ['electrician', 'plumber', 'ac_repair', 'fridge_repair', 'home_moving'] as const;
type ListingGroup = 'vehicle' | 'service';
const GROUP_CATEGORIES: Record<ListingGroup, readonly CustomerListingCategory[]> = {
  vehicle: VEHICLE_KINDS,
  service: SERVICE_KINDS,
};
const POST_CATEGORIES: readonly CustomerListingCategory[] = [...VEHICLE_KINDS, ...SERVICE_KINDS];
const inputClass = 'min-h-12 w-full rounded-xl border border-brand-200 bg-white px-3.5 text-sm text-ink-900 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15';
const areaOptions = getAllMCCAreas({ activeOnly: true });

type Fields = {
  title: string;
  description: string;
  phone: string;
  contactName: string;
  model: string;
  modelYear: string;
  seatCount: string;
  hasAc: string;
  driverName: string;
};

function initialFields(listing?: ServiceListing | null): Fields {
  return {
    title: listing?.titleBn ?? '',
    description: listing?.descriptionBn ?? '',
    phone: listing?.contactPhonePublic ?? '',
    contactName: listing?.operatorBn ?? '',
    model: listing?.modelNameBn ?? '',
    modelYear: listing?.modelYear?.toString() ?? '',
    seatCount: listing?.seatCount?.toString() ?? '',
    hasAc: listing?.hasAc === true ? 'yes' : listing?.hasAc === false ? 'no' : '',
    driverName: listing?.driverNameBn ?? '',
  };
}

export default function CustomerServicePostForm({
  initialCategory,
  initialGroup,
  initialListing,
}: {
  initialCategory?: CustomerListingCategory;
  initialGroup?: ListingGroup;
  initialListing?: ServiceListing | null;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const savedCategory = initialListing
    ? customerServiceCategoryForListing(initialListing.category, initialListing.tags)
    : null;
  const [category, setCategory] = useState<CustomerListingCategory | null>(
    savedCategory ?? initialCategory ?? (initialGroup === 'vehicle' ? 'gari' : null)
  );
  const [fields, setFields] = useState(() => initialFields(initialListing));
  const [areas, setAreas] = useState<string[]>(initialListing?.areaIds ?? []);
  const [selectedArea, setSelectedArea] = useState('');
  const [images, setImages] = useState<string[]>(() => {
    const saved = initialListing?.photos?.length ? initialListing.photos : [initialListing?.imageUrl ?? ''];
    return saved.filter(Boolean) as string[];
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isVehicle = category != null && VEHICLE_KINDS.includes(category as (typeof VEHICLE_KINDS)[number]);
  const isGari = category === 'gari';
  const isDriverVehicle = category === 'auto' || category === 'cng';
  const categoryOptions = initialGroup ? GROUP_CATEGORIES[initialGroup] : POST_CATEGORIES;
  const update = (key: keyof Fields, value: string) => setFields((current) => ({ ...current, [key]: value }));
  const changeCategory = (next: CustomerListingCategory) => {
    setCategory(next);
    setFields(initialFields());
    setAreas([]);
    setSelectedArea('');
    setImages([]);
    setError('');
    setNotice('');
  };

  const uploadImages = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length || !user) return;
    const max = isGari ? 10 : 1;
    if (images.length + files.length > max) {
      setError(`সর্বোচ্চ ${max}টি ছবি যোগ করা যাবে।`);
      return;
    }
    setUploading(true);
    setError('');
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const result = await uploadServiceListingImage(user.id, file);
        if (!result.success) throw new Error(result.error);
        uploaded.push(result.data);
      }
      setImages((current) => [...current, ...uploaded]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ছবি আপলোড করা যায়নি।');
    } finally {
      setUploading(false);
    }
  };

  const save = async (mode: 'draft' | 'submit') => {
    if (busy || uploading) return;
    setError('');
    setNotice('');
    if (!category) {
      setError('আপনি কোন সেবা প্রদান করেন তা নির্বাচন করুন।');
      return;
    }
    if (!normalizeBdPhone(fields.phone)) {
      setError('সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।');
      return;
    }
    if (isGari && !images.length) {
      setError('যানবাহনের অন্তত একটি ছবি যোগ করুন।');
      return;
    }
    if (isGari && !fields.contactName.trim()) {
      setError('যোগাযোগ ব্যক্তির নাম বা এজেন্সির নাম লিখুন।');
      return;
    }
    if (isGari && !fields.model.trim()) {
      setError('গাড়ির মডেল লিখুন।');
      return;
    }
    if (isDriverVehicle && !fields.driverName.trim()) {
      setError('ড্রাইভারের নাম লিখুন।');
      return;
    }
    const seatCount = fields.seatCount.trim() ? Number(fields.seatCount) : undefined;
    if (category === 'gari' &&
      (seatCount === undefined || !Number.isInteger(seatCount) || seatCount < 1 || seatCount > 100)) {
      setError('গাড়ির যাত্রী ধারণক্ষমতা ১ থেকে ১০০ জনের মধ্যে লিখুন।');
      return;
    }
    const modelYear = fields.modelYear.trim() ? Number(fields.modelYear) : undefined;
    if (modelYear !== undefined &&
      (!Number.isInteger(modelYear) || modelYear < 1950 || modelYear > new Date().getFullYear() + 1)) {
      setError('গাড়ির মডেল সাল সঠিকভাবে লিখুন।');
      return;
    }

    const input: CustomerServiceListingInput = {
      category,
      vehicleKind: isVehicle ? (category === 'gari' ? 'গাড়ি' : category === 'auto' ? 'অটো' : 'CNG') : undefined,
      titleBn: isDriverVehicle ? fields.driverName.trim() : fields.title.trim(),
      subtitleBn: '',
      summaryBn: isVehicle ? fields.description.trim().slice(0, 800) : undefined,
      descriptionBn: fields.description.trim(),
      imageUrl: images[0],
      photos: images,
      areaIds: isGari ? [] : areas,
      tags: [],
      contactPhonePublic: fields.phone.trim(),
      contactName: isGari ? fields.contactName.trim() : undefined,
      modelNameBn: isGari ? fields.model.trim() : undefined,
      modelYear: isGari ? modelYear : undefined,
      seatCount: isGari ? seatCount : undefined,
      hasAc: isGari && fields.hasAc ? fields.hasAc === 'yes' : undefined,
      driverNameBn: isVehicle ? fields.driverName.trim() || undefined : undefined,
    };

    setBusy(true);
    const result = initialListing
      ? await updateCustomerServiceListing(initialListing.id, input, mode)
      : await createCustomerServiceListing(input, mode);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    if (mode === 'draft') {
      setNotice('খসড়া সংরক্ষণ করা হয়েছে।');
      if (!initialListing) router.push('/dashboard/service-listings');
    } else {
      router.push('/dashboard/service-listings');
    }
    router.refresh();
  };

  const field = (label: string, key: keyof Fields, required = false, hint?: string, type = 'text') => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold text-ink-700">{label}{required && <span className="text-rose-600"> *</span>}</span>
      <input className={inputClass} type={type} required={required} value={fields[key]} onChange={(event) => update(key, event.target.value)} />
      {hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}
    </label>
  );
  const textArea = (label: string, key: keyof Fields, required = false) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold text-ink-700">{label}{required && <span className="text-rose-600"> *</span>}</span>
      <textarea className={`${inputClass} min-h-28 py-3`} required={required} value={fields[key]} onChange={(event) => update(key, event.target.value)} />
    </label>
  );

  return (
    <form onSubmit={(event) => { event.preventDefault(); void save('submit'); }} className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:px-5 sm:py-6">
      <header className="rounded-2xl border border-brand-100 bg-gradient-to-br from-white to-mist-50 p-4 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
            {isVehicle || initialGroup === 'vehicle' ? <Car className="h-5 w-5" aria-hidden="true" /> : <Wrench className="h-5 w-5" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-black tracking-tight text-ink-900 sm:text-2xl">{initialListing ? 'পোস্ট সম্পাদনা' : initialGroup === 'vehicle' ? 'গাড়ি, অটো ও CNG পোস্ট' : initialGroup === 'service' ? 'মেরামত ও বাসা বদল সেবার পোস্ট' : 'গাড়ি ও সেবার পোস্ট তৈরি'}</h1>
            <p className="mt-1 text-sm leading-relaxed text-ink-600">তথ্য যাচাইয়ের পর প্রকাশিত হবে। পোস্টের অবস্থা ড্যাশবোর্ডে দেখতে পারবেন।</p>
          </div>
        </div>
      </header>

      <section className="space-y-4 rounded-2xl border border-brand-100 bg-white p-4 shadow-sm sm:p-6">
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-ink-800">{initialGroup === 'vehicle' ? 'আপনার যানবাহন নির্বাচন করুন' : 'আপনি কোন সেবা প্রদান করেন?'} <span className="text-rose-600">*</span></span>
          <select
            required
            value={category ?? ''}
            disabled={Boolean(initialListing)}
            onChange={(event) => changeCategory(event.target.value as CustomerListingCategory)}
            className={inputClass}
          >
            <option value="" disabled>{initialGroup === 'vehicle' ? 'যানবাহন নির্বাচন করুন' : 'সেবা নির্বাচন করুন'}</option>
            {categoryOptions.map((option) => (
              <option key={option} value={option}>{LABEL[option]}</option>
            ))}
          </select>
        </label>
        {!category ? (
          <p className="rounded-xl bg-mist-50 p-4 text-sm text-ink-600">শুরু করতে একটি সেবা নির্বাচন করুন।</p>
        ) : (
        <>
        {isGari ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {field('গাড়ির নাম', 'title', true)}
              {field('গাড়ির মডেল', 'model', true)}
              {field('যোগাযোগ ব্যক্তির নাম / এজেন্সি', 'contactName', true)}
              <div className="sm:col-span-2">{field('মোবাইল নম্বর', 'phone', true, 'নম্বরটি যোগাযোগ বাটনের জন্য ব্যবহার হবে।', 'tel')}</div>
              {field('ড্রাইভারের নাম (ঐচ্ছিক)', 'driverName')}
              {field('মডেল সাল (ঐচ্ছিক)', 'modelYear', false, undefined, 'number')}
              {field('যাত্রী ধারণক্ষমতা / সিট', 'seatCount', true, 'গাড়ির জন্য প্রয়োজনীয়।', 'number')}
              <label className="block">
                <span className="mb-1 block text-sm font-bold text-ink-700">এসি সুবিধা (ঐচ্ছিক)</span>
                <select className={inputClass} value={fields.hasAc} onChange={(event) => update('hasAc', event.target.value)}>
                  <option value="">উল্লেখ নেই</option>
                  <option value="yes">আছে</option>
                  <option value="no">নেই</option>
                </select>
              </label>
              <div className="sm:col-span-2">{textArea('যানবাহনের বিস্তারিত', 'description', true)}</div>
            </div>
          </>
        ) : isDriverVehicle ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {field('ড্রাইভারের নাম', 'driverName', true)}
            {field('মোবাইল নম্বর', 'phone', true, 'যোগাযোগের জন্য ব্যবহার হবে।', 'tel')}
            <div className="sm:col-span-2">{textArea('বিস্তারিত বিবরণ (ঐচ্ছিক)', 'description')}</div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {field('নাম', 'title', true)}
            {field('মোবাইল নম্বর', 'phone', true, 'নম্বরটি যোগাযোগ বাটনের জন্য ব্যবহার হবে।', 'tel')}
            <div className="sm:col-span-2">{textArea('বিস্তারিত বিবরণ (ঐচ্ছিক)', 'description')}</div>
          </div>
        )}
        </>
        )}
      </section>

      {category && !isGari && <section className="space-y-3 rounded-2xl border border-brand-100 bg-white p-4 shadow-sm sm:p-6">
        <div>
          <h2 className="font-bold text-ink-800">সেবার এলাকা (ঐচ্ছিক)</h2>
          <div className="mt-2 flex gap-2">
            <div className="min-w-0 flex-1">
              <LocationSelectInput id="customer-listing-area" value={selectedArea} onChange={(value) => setSelectedArea(value ?? '')} placeholder="এলাকা নির্বাচন করুন" source={createAreaSource(areaOptions)} size="sm" />
            </div>
            <button type="button" disabled={!selectedArea || areas.includes(selectedArea)} onClick={() => { setAreas((current) => [...current, selectedArea]); setSelectedArea(''); }} className="min-h-11 shrink-0 rounded-lg border border-brand-200 px-3 text-sm font-bold disabled:opacity-50">যোগ</button>
          </div>
          <ul className="mt-2 flex flex-wrap gap-2">
            {areas.map((area) => <li key={area}><button type="button" onClick={() => setAreas((current) => current.filter((value) => value !== area))} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">{areaOptions.find((item) => item.id === area)?.nameBn ?? area} ×</button></li>)}
          </ul>
        </div>
      </section>}

      {category && (isGari || isDriverVehicle) && <section className="rounded-2xl border border-brand-100 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="mb-2 font-bold text-ink-800">{isGari ? 'গাড়ির ছবি' : 'গাড়ির ছবি (ঐচ্ছিক)'}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((url, index) => (
            <div key={`${url}-${index}`} className="relative aspect-[4/3] overflow-hidden rounded-lg border border-brand-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`${LABEL[category]} ছবি ${index + 1}`} className="h-full w-full object-cover" />
              <button type="button" onClick={() => setImages((current) => current.filter((_, item) => item !== index))} aria-label="ছবি সরান" className="absolute right-1 top-1 rounded-full bg-white p-1 text-rose-700"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {images.length < (isGari ? 10 : 1) && (
            <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-brand-200 text-sm font-semibold text-brand-700">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              {uploading ? 'আপলোড হচ্ছে…' : 'ছবি যোগ করুন'}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple={isGari} disabled={uploading} onChange={(event) => void uploadImages(event)} className="sr-only" />
            </label>
          )}
        </div>
        <p className="mt-2 text-xs text-ink-500">JPG, PNG, WebP বা AVIF; প্রতি ছবি সর্বোচ্চ ৫MB।{isGari ? ' অন্তত একটি, সর্বোচ্চ ১০টি ছবি।' : ' একটি ছবি ঐচ্ছিক।'}</p>
      </section>}

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" disabled={busy || uploading || !category} onClick={() => void save('draft')} className="min-h-11 rounded-lg border border-brand-200 px-4 text-sm font-bold text-brand-800 disabled:opacity-50">খসড়া সংরক্ষণ</button>
        <button type="submit" disabled={busy || uploading || !category} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 text-sm font-bold text-white disabled:opacity-50">{(busy || uploading) && <Loader2 className="h-4 w-4 animate-spin" />}প্রকাশের জন্য জমা দিন</button>
      </div>
    </form>
  );
}
