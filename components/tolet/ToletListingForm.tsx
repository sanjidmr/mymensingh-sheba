'use client';

import React, { useRef, useState } from 'react';
import { AlertTriangle, Building2, Camera, FileText, Loader2, MapPin, Minus, Phone, Plus, Save, Send, Wallet } from 'lucide-react';
import { TOLET_AREA_SOURCE } from '@/lib/tolet-areas';
import LocationSelectInput from '@/components/LocationSelectInput';
import { TOLET_FACILITY_OPTIONS } from '@/lib/filter-definitions';
import SectionCard from '@/components/forms/SectionCard';
import {
  TOLET_PROPERTY_TYPE_INFO,
  type ToletListing,
  type ToletListingInput,
  type ToletPropertyType,
} from '@/lib/tolet-types';
import { PhotoUploader } from '@/components/tolet/PhotoUploader';
import { cn } from '@/lib/utils';
import { isValidBDPhone, normalizePhone } from '@/lib/phone';
import { toBengaliDigits } from '@/lib/bengali-numerals';

/**
 * One-page To-Let listing form.
 *
 * Design intent
 * -------------
 * Posting a rental ad used to be a nine-step wizard, which made owners click
 * "next" eight times before they could publish. The whole listing is a short,
 * flat set of facts, so it is presented as a single continuous form: title →
 * description → photos → type → area/address → floor & start month → rent →
 * room counts → available facilities → missing facilities → publish.
 *
 * Everything else is deliberately unchanged: Supabase is called through the
 * same service layer, photos go to the same bucket, new listings still land in
 * `pending_review`, and the platform-fee engine is untouched. The owner is
 * never shown a fee, a fee tier, or a commission — they only type the rent.
 */

/** Every field the form can raise a validation error on. */
type FieldKey = keyof FormState;

interface FormState {
  phone: string;
  title: string;
  description: string;
  photos: string[];
  propertyType: ToletPropertyType;
  areaId: string;
  specificAddress: string;
  floor: string;
  availableFrom: string;
  rentPrice: string;
  bedrooms: string;
  bathrooms: string;
  balconies: string;
  hasDrawingRoom: boolean;
  hasDiningRoom: boolean;
  totalRooms?: string;
  facilitiesText: string;
  unavailableFacilitiesText: string;
}

const defaultForm: FormState = {
  phone: '',
  title: '',
  description: '',
  photos: [],
  propertyType: 'family',
  areaId: '',
  specificAddress: '',
  floor: '',
  availableFrom: '',
  rentPrice: '',
  bedrooms: '1',
  bathrooms: '1',
  balconies: '1',
  hasDrawingRoom: false,
  hasDiningRoom: false,
  totalRooms: undefined,
  facilitiesText: '',
  unavailableFacilitiesText: '',
};

const PROPERTY_TYPE_OPTIONS: Array<{ value: ToletPropertyType; label: string }> = [
  { value: 'flat', label: 'ফ্ল্যাট বাসা' },
  { value: 'sublet', label: 'সাবলেট' },
  { value: 'bachelor', label: 'ব্যাচেলর' },
  { value: 'mess', label: 'মেস' },
  { value: 'hostel', label: 'হোস্টেল' },
  { value: 'family', label: 'হাফ বিল্ডিং' },
];

const MONTH_OPTIONS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

// ---------------------------------------------------------------------------
// Facilities: free text on screen, tokens in the database
// ---------------------------------------------------------------------------
//
// The owner writes plain sentences, but `tolet_listings.facilities` is a
// `TEXT[]` and the public directory filters on it. A token that exactly matches
// a known facility label (or id) is therefore stored as its canonical id — so
// directory filters keep working — while anything the directory has never heard
// of is stored verbatim and simply rendered as written. Existing listings that
// already hold ids are shown back to the owner as readable Bangla labels.

const FACILITY_LABEL_BY_ID = new Map<string, string>();
const FACILITY_ID_BY_KEY = new Map<string, string>();

/** Normalises a token for duplicate detection and known-label lookup. */
function facilityKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

for (const option of TOLET_FACILITY_OPTIONS) {
  FACILITY_LABEL_BY_ID.set(option.id, option.labelBn);
  FACILITY_ID_BY_KEY.set(facilityKey(option.labelBn), option.id);
  FACILITY_ID_BY_KEY.set(facilityKey(option.id), option.id);
}

/** Stored token array → textarea text. Known ids become their Bangla label. */
function facilitiesToText(items?: string[]): string {
  if (!items || items.length === 0) return '';
  return items
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .map((item) => FACILITY_LABEL_BY_ID.get(item) ?? item)
    .join('\n');
}

/** Textarea text → stored token array. Comma, semicolon or newline separated. */
function textToFacilities(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[\n,;،，]+/)) {
    const token = raw.trim().replace(/\s+/g, ' ');
    if (!token) continue;
    const value = FACILITY_ID_BY_KEY.get(facilityKey(token)) ?? token;
    const dedupe = value.toLowerCase();
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    out.push(value);
    if (out.length >= 40) break;
  }
  return out;
}

function fromListing(listing: ToletListing): FormState {
  return {
    phone: listing.phone ?? '',
    title: listing.title,
    description: listing.description,
    photos: listing.photos,
    propertyType: listing.propertyType,
    areaId: listing.areaId,
    specificAddress: listing.specificAddress,
    floor: listing.floor || '',
    availableFrom: listing.availableFrom || '',
    rentPrice: String(listing.rentPrice),
    bedrooms: String(Math.min(10, Math.max(1, listing.bedrooms))),
    bathrooms: String(Math.min(10, Math.max(0, listing.bathrooms))),
    balconies: String(Math.min(5, Math.max(0, listing.balconies))),
    hasDrawingRoom: listing.hasDrawingRoom ?? false,
    hasDiningRoom: listing.hasDiningRoom ?? false,
    totalRooms: listing.totalRooms == null ? '' : String(listing.totalRooms),
    facilitiesText: facilitiesToText(listing.facilities),
    unavailableFacilitiesText: facilitiesToText(listing.unavailableFacilities),
  };
}

/** Shared input styling: full-width, touch-friendly, small readable type. */
function controlClass(invalid?: boolean): string {
  return cn(
    'w-full rounded-xl border bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-700/15',
    invalid ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200'
  );
}

function Field({
  id,
  label,
  required,
  optional,
  error,
  hint,
  group,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  hint?: string;
  /** True when the field wraps several controls instead of one labelled input. */
  group?: boolean;
  children: React.ReactNode;
}) {
  const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-800';
  const labelContent = (
    <>
      {label}
      {optional && (
        <span className="ml-1.5 text-[11px] font-medium text-slate-400">
          (ঐচ্ছিক)
        </span>
      )}
      {required && (
        <span className="ml-0.5 text-rose-500" aria-hidden="true">
          *
        </span>
      )}
    </>
  );

  return (
    <div id={`tolet-field-${id}`} {...(group ? { role: 'group', 'aria-label': label } : {})}>
      {group ? (
        <span className={labelClass}>{labelContent}</span>
      ) : (
        <label htmlFor={`tolet-${id}`} className={labelClass}>
          {labelContent}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  min = 0,
  max = 20,
  required = false,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  min?: number;
  max?: number;
  required?: boolean;
  error?: string;
}) {
  return (
    <div id={`tolet-field-${id}`}>
      <label htmlFor={`tolet-${id}`} className="mb-1.5 block text-[13px] font-semibold text-slate-700">{label}</label>
      <input
        id={`tolet-${id}`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => {
          if (!event.target.value) return;
          const parsed = Number(event.target.value);
          if (Number.isFinite(parsed)) onChange(String(Math.min(max, Math.max(min, parsed))));
        }}
        placeholder="যেমন: ২"
        required={required}
        className={controlClass()}
      />
      {error && <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}

function QuantityField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  error?: string;
}) {
  const parsedValue = Number(value);
  const currentValue = Number.isFinite(parsedValue) ? parsedValue : min;

  return (
    <div id={`tolet-field-${id}`}>
      <span id={`tolet-label-${id}`} className="mb-1 block text-[12px] font-semibold text-slate-700 sm:mb-1.5 sm:text-[13px]">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={`tolet-label-${id}`}
        className="grid min-h-11 grid-cols-[32px_minmax(16px,1fr)_32px] items-center overflow-hidden rounded-xl border border-slate-200 bg-white sm:min-h-12 sm:grid-cols-[48px_1fr_48px]"
      >
        <button
          type="button"
          onClick={() => onChange(String(Math.max(min, currentValue - 1)))}
          disabled={currentValue <= min}
          aria-label={`${label} কমান`}
          className="flex h-11 items-center justify-center text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 sm:h-12"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <output
          aria-live="polite"
          className="text-center text-[15px] font-extrabold tabular-nums text-slate-900 sm:text-base"
        >
          {toBengaliDigits(currentValue)}
        </output>
        <button
          type="button"
          onClick={() => onChange(String(Math.min(max, currentValue + 1)))}
          disabled={currentValue >= max}
          aria-label={`${label} বাড়ান`}
          className="flex h-11 items-center justify-center text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 sm:h-12"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {error && <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}

export interface ToletListingFormProps {
  mode: 'owner' | 'admin';
  initialPhone?: string;
  initialListing?: ToletListing;
  onUploadFile: (file: File) => Promise<string>;
  onSubmit: (
    input: ToletListingInput,
    draft: boolean
  ) => Promise<{ success: boolean; error?: string }>;
  onDone: (action: 'created' | 'updated' | 'draft_saved') => void;
}

export function ToletListingForm({
  mode,
  initialPhone = '',
  initialListing,
  onUploadFile,
  onSubmit,
  onDone,
}: ToletListingFormProps) {
  const [form, setForm] = useState<FormState>(() =>
    initialListing
      ? fromListing(initialListing)
      : { ...defaultForm, phone: initialPhone }
  );
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  // A ref, not the state flag: two clicks in the same tick both read the old
  // state, and only the ref closes that window.
  const submittingRef = useRef(false);

  const typeInfo = TOLET_PROPERTY_TYPE_INFO[form.propertyType];
  const isMessLike = typeInfo?.isMessLike ?? false;
  const isEditing = Boolean(initialListing);
  const alreadyPublished = initialListing?.status === 'approved';
  const busy = submitting || uploadingPhotos;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError('');
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  /** First blocking problem, checked in the same order the fields are shown. */
  const validate = (forDraft: boolean): { field: FieldKey; message: string } | null => {
    if (form.title.trim().length < 8) {
      return { field: 'title', message: 'বিজ্ঞাপনের শিরোনাম অন্তত ৮ অক্ষর লিখুন।' };
    }
    if (!isValidBDPhone(form.phone)) {
      return { field: 'phone', message: 'ফোন নম্বর দেওয়া বাধ্যতামূলক। সঠিক বাংলাদেশি মোবাইল নম্বর দিন।' };
    }
    // A draft only needs to be identifiable; the rest can wait.
    if (forDraft) return null;
    if (!form.areaId) return { field: 'areaId', message: 'এলাকা নির্বাচন করুন।' };
    if (form.specificAddress.trim().length < 5) {
      return { field: 'specificAddress', message: 'সুনির্দিষ্ট ঠিকানা অন্তত ৫ অক্ষর লিখুন।' };
    }
    const rent = Number(form.rentPrice);
    if (!form.rentPrice.trim() || !Number.isFinite(rent)) {
      return { field: 'rentPrice', message: 'মাসিক ভাড়া লিখুন।' };
    }
    if (rent < 100) {
      return { field: 'rentPrice', message: 'মাসিক ভাড়া ১০০ টাকার কম হতে পারবে না।' };
    }
    if (rent > 500000) {
      return { field: 'rentPrice', message: 'ভাড়া খুব বেশি মনে হচ্ছে (সর্বোচ্চ ৫,০০,০০০ টাকা)।' };
    }
    if (isMessLike) {
      if (!(Number(form.totalRooms) >= 1) || Number(form.totalRooms) > 100) {
        return { field: 'totalRooms', message: 'মোট সিট/শয্যা সংখ্যা দিন।' };
      }
    } else {
      if (Number(form.bedrooms) < 1 || Number(form.bedrooms) > 10) {
        return { field: 'bedrooms', message: 'বেডরুম সংখ্যা ১ থেকে ১০-এর মধ্যে লিখুন।' };
      }
      if (Number(form.bathrooms) < 0 || Number(form.bathrooms) > 10) {
        return { field: 'bathrooms', message: 'বাথরুম সংখ্যা ০ থেকে ১০-এর মধ্যে লিখুন।' };
      }
      if (form.balconies && (Number(form.balconies) < 0 || Number(form.balconies) > 5)) {
        return { field: 'balconies', message: 'বারান্দার সংখ্যা ০ থেকে ৫-এর মধ্যে লিখুন।' };
      }
    }
    return null;
  };

  const focusField = (field: FieldKey) => {
    if (typeof document === 'undefined') return;
    const wrapper = document.getElementById(`tolet-field-${field}`);
    if (!wrapper) return;
    wrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });
    wrapper.querySelector<HTMLElement>('input, textarea, select, button, [role="button"]')?.focus({ preventScroll: true });
  };

  const buildInput = (): ToletListingInput => ({
    phone: normalizePhone(form.phone) ?? '',
    title: form.title.trim(),
    propertyType: form.propertyType,
    areaId: form.areaId,
    specificAddress: form.specificAddress.trim(),
    rentPrice: Number(form.rentPrice) || 0,
    bedrooms: Number(form.bedrooms) || 0,
    bathrooms: Number(form.bathrooms) || 0,
    balconies: Number(form.balconies) || 0,
    hasDrawingRoom: form.hasDrawingRoom,
    hasDiningRoom: form.hasDiningRoom,
    totalRooms: isMessLike ? Number(form.totalRooms) || undefined : undefined,
    floor: form.floor.trim() || undefined,
    availableFrom: form.availableFrom.trim() || undefined,
    facilities: textToFacilities(form.facilitiesText),
    unavailableFacilities: textToFacilities(form.unavailableFacilitiesText),
    description: form.description.trim(),
    photos: form.photos,
  });

  const submit = async (draft: boolean) => {
    if (submittingRef.current) return;
    const problem = validate(draft);
    if (problem) {
      // Nothing is submitted and the form state is untouched, so every value the
      // owner already typed stays on screen.
      setErrors({ [problem.field]: problem.message });
      setFormError(problem.message);
      focusField(problem.field);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrors({});
    setFormError('');
    try {
      const result = await onSubmit(buildInput(), draft);
      if (!result.success) {
        const raw = result.error || 'জমা দিতে ব্যর্থ হয়েছে। আবার চেষ্টা করুন।';
        setFormError(
          raw.includes('row-level security')
            ? 'এই কাজটি সম্পাদনের অনুমতি নেই। আপনার সেশন বা ভূমিকা যাচাই করুন।'
            : raw
        );
        return;
      }
      onDone(draft ? 'draft_saved' : isEditing ? 'updated' : 'created');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'জমা দিতে ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
      className="tolet-listing-form space-y-2.5 sm:space-y-4"
    >
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] font-medium text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <SectionCard title="মূল তথ্য" icon={FileText} description="বিজ্ঞাপনের পরিচিতি ও বাসার ধরন দিন।">
        {/* 1 — শিরোনাম */}
        <Field
          id="title"
          label="বাসার নাম / বিজ্ঞাপনের নাম"
          required
          error={errors.title}
        >
          <input
            id="tolet-title"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            maxLength={120}
            placeholder="যেমন: চরপাড়ায় ২ বেডরুমের ফ্ল্যাট"
            className={controlClass(Boolean(errors.title))}
          />
        </Field>

        {/* 2 — বিবরণ */}
        <Field
          id="description"
          label="বিবরণ"
          optional
        >
          <textarea
            id="tolet-description"
            rows={2}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            maxLength={2000}
            placeholder="যেমন: ২ বেডরুম, লিফট ও গ্যাস আছে"
            className={cn(controlClass(Boolean(errors.description)), 'resize-y')}
          />
        </Field>

        <Field id="propertyType" label="বাসার ধরন" required group>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ...PROPERTY_TYPE_OPTIONS,
              ...(Object.keys(TOLET_PROPERTY_TYPE_INFO) as ToletPropertyType[])
                .filter((type) =>
                  type === form.propertyType &&
                  !PROPERTY_TYPE_OPTIONS.some((option) => option.value === type)
                )
                .map((type) => ({
                  value: type,
                  label: TOLET_PROPERTY_TYPE_INFO[type].labelBn,
                })),
            ].map(({ value: pt, label }) => {
              const selected = form.propertyType === pt;
              return (
                <button
                  key={pt}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => set('propertyType', pt)}
                  className={cn(
                    'min-h-11 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors sm:text-[13px]',
                    selected
                      ? 'border-emerald-800 bg-emerald-800 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-700/60'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Field>
      </SectionCard>

      <SectionCard title="যোগাযোগ" icon={Phone}>
        <Field
          id="phone"
          label="মোবাইল নম্বর"
          required
          error={errors.phone}
        >
          <input
            id="tolet-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(event) => set('phone', event.target.value)}
            placeholder="০১৭১২৩৪৫৬৭৮"
            required
            aria-invalid={Boolean(errors.phone)}
            className={controlClass(Boolean(errors.phone))}
          />
        </Field>
      </SectionCard>

      <SectionCard title="বাসার ছবি" icon={Camera}>
        <div id="tolet-field-photos">
          <PhotoUploader
            photos={form.photos}
            onChange={(photos) => set('photos', photos)}
            onUpload={onUploadFile}
            onBusyChange={setUploadingPhotos}
            label="ছবি বাছাই করুন"
          />
        </div>

      </SectionCard>

      <SectionCard title="এলাকা ও ঠিকানা" icon={MapPin}>
        <Field id="areaId" label="এলাকা নির্বাচন" required error={errors.areaId}>
          <LocationSelectInput
            id="areaId"
            value={form.areaId || null}
            onChange={(areaId) => set('areaId', areaId ?? '')}
            placeholder="আপনার এলাকা নির্বাচন করুন"
            source={TOLET_AREA_SOURCE}
            size="md"
          />
        </Field>

        <Field
          id="specificAddress"
          label="সুনির্দিষ্ট ঠিকানা"
          required
          error={errors.specificAddress}
        >
          <textarea
            id="tolet-specificAddress"
            rows={2}
            value={form.specificAddress}
            onChange={(e) => set('specificAddress', e.target.value)}
            maxLength={200}
            placeholder="যেমন: চরপাড়া নাহার মেমোরিয়াল রোড, ময়মনসিংহ"
            className={cn(controlClass(Boolean(errors.specificAddress)), 'resize-y')}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="floor" label="কত তলায়" optional>
            <input
              id="tolet-floor"
              value={form.floor}
              onChange={(e) => set('floor', e.target.value)}
              maxLength={40}
              placeholder="যেমন: ৩য় তলা"
              className={controlClass()}
            />
          </Field>
          <Field id="availableFrom" label="কোন মাস থেকে ভাড়া দেওয়া হবে" optional>
            <select
              id="tolet-availableFrom"
              value={form.availableFrom}
              onChange={(e) => set('availableFrom', e.target.value)}
              className={controlClass()}
            >
              <option value="">মাস নির্বাচন করুন</option>
              {MONTH_OPTIONS.map((month) => (
                <option key={month} value={month}>
                  {month}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="মাসিক ভাড়া ও ঘরের তথ্য" icon={Wallet}>
        <Field
          id="rentPrice"
          label="মাসিক ভাড়া (৳)"
          required
          error={errors.rentPrice}
        >
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
              ৳
            </span>
            <input
              id="tolet-rentPrice"
              type="number"
              inputMode="numeric"
              min={100}
              max={500000}
              step={100}
              value={form.rentPrice || ''}
              onChange={(e) => set('rentPrice', e.target.value)}
              placeholder="মাসিক ভাড়া লিখুন"
              className={cn(controlClass(Boolean(errors.rentPrice)), 'pl-8 font-bold tabular-nums')}
            />
          </div>
        </Field>

        {/* 8 — বেডরুম, বাথরুম ও বারান্দা */}
        <Field
          id="rooms"
          label={isMessLike ? 'মোট সিট / শয্যা সংখ্যা' : 'বেডরুম, বাথরুম ও বারান্দার সংখ্যা'}
          group
        >
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-2">
            {isMessLike ? (
              <NumberField
                id="totalRooms"
                label="সিট / শয্যা"
                value={form.totalRooms ?? ''}
                onChange={(v) => set('totalRooms', v)}
                min={1}
                max={100}
                required
                error={errors.totalRooms}
              />
            ) : (
              <>
                <QuantityField
                  id="bedrooms"
                  label="বেডরুম"
                  value={form.bedrooms}
                  onChange={(v) => set('bedrooms', v)}
                  min={1}
                  max={10}
                  error={errors.bedrooms}
                />
                <QuantityField
                  id="bathrooms"
                  label="বাথরুম"
                  value={form.bathrooms}
                  onChange={(v) => set('bathrooms', v)}
                  min={0}
                  max={10}
                  error={errors.bathrooms}
                />
                <QuantityField
                  id="balconies"
                  label="বারান্দা"
                  value={form.balconies}
                  onChange={(v) => set('balconies', v)}
                  min={0}
                  max={5}
                  error={errors.balconies}
                />
              </>
            )}
          </div>
          {!isMessLike && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {([
                ['hasDrawingRoom', 'ড্রয়িং রুম'],
                ['hasDiningRoom', 'ডাইনিং রুম'],
              ] as const).map(([key, label]) => (
                <div
                  key={key}
                  className="flex min-w-0 flex-col items-start gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-3 sm:py-2"
                >
                  <span className="text-[13px] font-semibold text-slate-700">{label}</span>
                  <div className="flex shrink-0 gap-1" role="group" aria-label={label}>
                    {[
                      { value: true, text: 'হ্যাঁ' },
                      { value: false, text: 'না' },
                    ].map((choice) => (
                      <button
                        key={String(choice.value)}
                        type="button"
                        aria-pressed={form[key] === choice.value}
                        onClick={() => set(key, choice.value)}
                        className={cn(
                          'min-h-10 min-w-10 rounded-lg border px-2 text-xs font-semibold',
                          form[key] === choice.value
                            ? 'border-emerald-800 bg-emerald-800 text-white'
                            : 'border-slate-200 bg-white text-slate-600'
                        )}
                      >
                        {choice.text}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Field>

      </SectionCard>

      <SectionCard title="সুবিধাসমূহ">
        <Field
          id="facilitiesText"
          label="কী কী সুবিধা রয়েছে"
          optional
          group
        >
          <textarea
            id="tolet-facilitiesText"
            rows={1}
            value={form.facilitiesText}
            onChange={(e) => set('facilitiesText', e.target.value)}
            maxLength={600}
            className={cn(controlClass(), 'resize-none')}
          />
        </Field>

        {/* 10 — যেসব সুবিধা নেই */}
        <Field
          id="unavailableFacilitiesText"
          label="যেসব সুবিধা নেই"
          optional
        >
          <textarea
            id="tolet-unavailableFacilitiesText"
            rows={1}
            value={form.unavailableFacilitiesText}
            onChange={(e) => set('unavailableFacilitiesText', e.target.value)}
            maxLength={600}
            placeholder="যেমন: লিফট নেই, পার্কিং নেই"
            className={cn(controlClass(), 'resize-y')}
          />
        </Field>
      </SectionCard>

      {/* 11 — বিজ্ঞাপন প্রকাশ করুন */}
      <div className="form-sticky-submit space-y-2.5">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60 sm:py-3.5"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : isEditing ? (
            <Save className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting
            ? 'অপেক্ষা করুন...'
            : isEditing
              ? 'পরিবর্তন সংরক্ষণ করুন'
              : 'বিজ্ঞাপন প্রকাশ করুন'}
        </button>

        {mode === 'owner' && !alreadyPublished && (
          <button
            type="button"
            onClick={() => submit(true)}
            disabled={busy}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:py-3"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            সংরক্ষণ
          </button>
        )}

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          {mode === 'admin'
            ? isEditing
              ? 'সংরক্ষণ করলে পরিবর্তনগুলো সাথে সাথে প্রয়োগ হবে।'
              : 'সংরক্ষণ করলে বিজ্ঞাপনটি যাচাইয়ের অপেক্ষায় থাকবে।'
            : alreadyPublished
              ? 'এই বিজ্ঞাপনটি ইতিমধ্যে প্রকাশিত — পরিবর্তন সংরক্ষিত হবে।'
              : 'জমা দেওয়ার পর বিজ্ঞাপনটি যাচাইয়ের অপেক্ষায় থাকবে। অনুমোদনের পর সবার কাছে প্রকাশিত হবে।'}
        </p>
      </div>
    </form>
  );
}
