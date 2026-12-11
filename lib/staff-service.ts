/**
 * Admin-managed staff services (কাজের বুয়া / Electrician / Plumber) data layer facade.
 * Uses Supabase when configured; otherwise falls back to the in-memory mock store.
 *
 * Privacy contract:
 *  - Public queries NEVER select phone_private and the mapper strips it defensively.
 *  - Public users only receive is_active profiles (RLS + facade both enforce).
 */
'use client';

import { isSupabaseConfigured, createClient } from './supabase/client';
import { safeUUID } from './safe';
import { toCamelObject, toSnakeObject } from './supabase/transform';
import type {
  StaffProfile,
  StaffProfileInput,
  StaffServiceKey,
  StaffReport,
  StaffReportStatus,
} from './staff-types';
import { STAFF_SERVICE_KEYS } from './staff-types';
import {
  mockAdminFetchStaffProfiles,
  mockAdminFetchStaffProfileById,
  mockCreateStaffProfile,
  mockUpdateStaffProfile,
  mockDeleteStaffProfile,
  mockCreateStaffReport,
  mockAdminFetchStaffReports,
  mockAdminUpdateStaffReportStatus,
} from './staff-service-mock';

export const staffStorageConfigured = isSupabaseConfigured;

// ---------------------------------------------------------------------------
// Row mapping helpers
// ---------------------------------------------------------------------------

function mapProfileRow(row: Record<string, unknown>, opts: { admin?: boolean } = {}): StaffProfile {
  const c = toCamelObject(row) as Record<string, unknown>;
  return {
    id: (c.id as string) || '',
    publicId: (c.serviceCode as string) || (c.publicId as string) || undefined,
    serviceSlug: (c.serviceSlug as StaffServiceKey) || 'electrician',
    nameBn: (c.nameBn as string) || '',
    titleBn: (c.titleBn as string) || '',
    imageUrl: (c.imageUrl as string) || '',
    areaIds: Array.isArray(c.areas) ? (c.areas as string[]) : [],
    workTypes: Array.isArray(c.workTypes) ? (c.workTypes as string[]) : [],
    workMode: (c.workMode as string) || undefined,
    timeSlot: (c.timeSlot as string) || undefined,
    experienceYears: Number(c.experienceYears ?? 0),
    availability: (c.availability as StaffProfile['availability']) || 'available',
    isEmergency: Boolean(c.isEmergency),
    salaryMin: c.salaryMin != null ? Number(c.salaryMin) : undefined,
    salaryMax: c.salaryMax != null ? Number(c.salaryMax) : undefined,
    rateLabel: (c.rateLabel as string) || undefined,
    aboutBn: (c.aboutBn as string) || '',
    isVerified: Boolean(c.isVerified),
    isActive: Boolean(c.isActive),
    phonePrivate: opts.admin ? (c.phonePrivate as string) || undefined : undefined,
    createdAt: (c.createdAt as string) || '',
    updatedAt: (c.updatedAt as string) || '',
  };
}

function mapReportRow(row: Record<string, unknown>): StaffReport {
  const c = toCamelObject(row) as Record<string, unknown>;
  return {
    id: (c.id as string) || '',
    profileId: (c.profileId as string) || '',
    serviceSlug: (c.serviceSlug as StaffServiceKey) || 'electrician',
    reporterId: (c.reporterId as string) || undefined,
    reporterName: (c.reporterName as string) || '',
    reason: (c.reason as string) || '',
    details: (c.details as string) || undefined,
    status: (c.status as StaffReportStatus) || 'open',
    createdAt: (c.createdAt as string) || '',
  };
}

function toProfileInsertObject(input: StaffProfileInput): Record<string, unknown> {
  return toSnakeObject({
    serviceSlug: input.serviceSlug,
    nameBn: input.nameBn,
    titleBn: input.titleBn,
    imageUrl: input.imageUrl,
    areas: input.areaIds,
    workTypes: input.workTypes,
    workMode: input.workMode,
    timeSlot: input.timeSlot,
    experienceYears: input.experienceYears,
    availability: input.availability,
    isEmergency: input.isEmergency,
    salaryMin: input.salaryMin,
    salaryMax: input.salaryMax,
    rateLabel: input.rateLabel,
    aboutBn: input.aboutBn,
    phonePrivate: input.phonePrivate,
    isVerified: input.isVerified,
    isActive: input.isActive,
  });
}

// ---------------------------------------------------------------------------
// Public: report a profile
// ---------------------------------------------------------------------------

export async function createStaffReport(input: {
  profileId: string;
  serviceSlug: StaffServiceKey;
  reporterId?: string;
  reporterName: string;
  reason: string;
  details?: string;
}): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return mockCreateStaffReport(input);
  }
  const client = createClient();
  if (!client) return { success: false, error: 'Supabase সংযুক্ত নয়' };
  const reportId = safeUUID();
  const { error } = await client.from('staff_profile_reports').insert({
    id: reportId,
    profile_id: input.profileId,
    service_slug: input.serviceSlug,
    reporter_id: input.reporterId || null,
    reporter_name: input.reporterName,
    reason: input.reason,
    details: input.details || null,
  });
  if (error) return { success: false, error: `রিপোর্ট জমা ব্যর্থ: ${error.message}` };
  return { success: true };
}

// ---------------------------------------------------------------------------
// Admin queries (profiles)
// ---------------------------------------------------------------------------

export async function adminFetchStaffProfiles(
  slug?: StaffServiceKey
): Promise<StaffProfile[]> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase সংযুক্ত নেই; কর্মী প্রোফাইল লোড করা যায়নি।');
  }
  const client = createClient();
  if (!client) throw new Error('Supabase ক্লায়েন্ট তৈরি করা যায়নি; আবার চেষ্টা করুন।');
  // `fn_admin_staff_profiles` is SECURITY DEFINER + is_admin() gated — the only
  // path that may read phone_private after the column REVOKE.
  let query = client.rpc('fn_admin_staff_profiles');
  if (slug) query = query.eq('service_slug', slug);
  const { data, error } = await query;
  if (error) throw new Error(`কর্মী প্রোফাইল লোড ব্যর্থ হয়েছে: ${error.message}`);
  return ((data as Record<string, unknown>[]) || []).map((row) => mapProfileRow(row, { admin: true }));
}

export async function adminFetchStaffProfileById(id: string): Promise<StaffProfile | null> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase সংযুক্ত নেই; কর্মী প্রোফাইল লোড করা যায়নি।');
  }
  const client = createClient();
  if (!client) throw new Error('Supabase ক্লায়েন্ট তৈরি করা যায়নি; আবার চেষ্টা করুন।');
  const { data, error } = await client
    .rpc('fn_admin_staff_profile', { p_id: id })
    .maybeSingle();
  if (error) throw new Error(`কর্মী প্রোফাইল লোড ব্যর্থ হয়েছে: ${error.message}`);
  if (!data) return null;
  return mapProfileRow(data as Record<string, unknown>, { admin: true });
}

export async function adminCreateStaffProfile(
  input: StaffProfileInput
): Promise<{ success: boolean; profile?: StaffProfile; error?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase সংযুক্ত নেই; কর্মী প্রোফাইল সংরক্ষণ করা যায়নি।' };
  }
  const client = createClient();
  if (!client) return { success: false, error: 'Supabase সংযুক্ত নয়' };
  const { data, error } = await client
    .from('staff_profiles')
    .insert(toProfileInsertObject(input))
    .select('id')
    .single();
  if (error || !data) {
    return { success: false, error: error?.message || 'সংরক্ষণ ব্যর্থ হয়েছে' };
  }
  const profile = await adminFetchStaffProfileById((data as { id: string }).id);
  return { success: true, profile: profile ?? undefined };
}

export async function adminUpdateStaffProfile(
  id: string,
  patch: Partial<StaffProfileInput>
): Promise<{ success: boolean; profile?: StaffProfile; error?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase সংযুক্ত নেই; কর্মী প্রোফাইল আপডেট করা যায়নি।' };
  }
  const client = createClient();
  if (!client) return { success: false, error: 'Supabase সংযুক্ত নয়' };
  const { error } = await client
    .from('staff_profiles')
    .update(toProfileInsertObject(patch as StaffProfileInput))
    .eq('id', id);
  if (error) {
    return { success: false, error: error?.message || 'আপডেট ব্যর্থ হয়েছে' };
  }
  const profile = await adminFetchStaffProfileById(id);
  return { success: true, profile: profile ?? undefined };
}

export async function deleteStaffProfile(
  id: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase সংযুক্ত নেই; প্রোফাইল মুছে ফেলা যায়নি।' };
  }
  const client = createClient();
  if (!client) return { success: false, error: 'Supabase সংযুক্ত নয়' };
  const { error } = await client.from('staff_profiles').delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ---------------------------------------------------------------------------
// Admin queries (reports)
// ---------------------------------------------------------------------------

export async function adminFetchStaffReports(): Promise<StaffReport[]> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase সংযুক্ত নেই; কর্মী প্রোফাইলের রিপোর্ট লোড করা যায়নি।');
  }
  const client = createClient();
  if (!client) throw new Error('Supabase ক্লায়েন্ট তৈরি করা যায়নি; আবার চেষ্টা করুন।');
  const { data, error } = await client
    .from('staff_profile_reports')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(`কর্মী প্রোফাইলের রিপোর্ট লোড ব্যর্থ হয়েছে: ${error.message}`);
  return (data || []).map((row: Record<string, unknown>) => mapReportRow(row));
}

export async function adminUpdateStaffReportStatus(
  id: string,
  status: StaffReportStatus
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, error: 'Supabase সংযুক্ত নেই; রিপোর্ট আপডেট করা যায়নি।' };
  }
  const client = createClient();
  if (!client) return { success: false, error: 'Supabase সংযুক্ত নয়' };
  const { error } = await client.from('staff_profile_reports').update({ status }).eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ---------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------

/** Admin-only: upload a staff profile photo into the public 'staff' bucket. */
export async function uploadStaffProfilePhoto(
  file: File
): Promise<{ success: boolean; url?: string; error?: string }> {
  if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
    return { success: false, error: 'শুধুমাত্র ছবি ফাইল (সর্বোচ্চ ৫MB) আপলোড করা যাবে' };
  }
  if (!isSupabaseConfigured) {
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(file);
    });
    return { success: true, url };
  }
  const client = createClient();
  if (!client) return { success: false, error: 'Supabase সংযুক্ত নয়' };
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `profiles/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await client.storage.from('staff').upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) return { success: false, error: `ছবি আপলোড ব্যর্থ: ${error.message}` };
  const { data } = client.storage.from('staff').getPublicUrl(path);
  return { success: true, url: data.publicUrl };
}

/** Resolves a staff profile photo raw value to a displayable src. */
export function resolveStaffImageUrl(src: string): string {
  if (!src) return '';
  if (/^(https?:|blob:|data:)/.test(src)) return src;
  const client = createClient();
  if (client) {
    const { data } = client.storage.from('staff').getPublicUrl(src);
    if (data.publicUrl) return data.publicUrl;
  }
  return src;
}