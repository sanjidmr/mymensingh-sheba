'use client';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

export type ProviderContactType = 'home-tutor' | 'vehicle';

export interface ProviderContact {
  name: string;
  phone: string;
}

export async function fetchProviderContact(
  providerType: ProviderContactType,
  providerId: string,
): Promise<ProviderContact> {
  if (!isSupabaseConfigured) {
    throw new Error('যোগাযোগের তথ্য এখন পাওয়া যাচ্ছে না।');
  }
  const client = createClient();
  if (!client) throw new Error('যোগাযোগের তথ্য এখন পাওয়া যাচ্ছে না।');

  const { data, error } = await client.rpc('fn_authenticated_provider_contact', {
    p_provider_type: providerType,
    p_provider_id: providerId,
  });
  if (error) throw new Error('যোগাযোগের তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।');

  const row = Array.isArray(data) ? data[0] : null;
  if (
    !row ||
    typeof row.provider_name !== 'string' ||
    typeof row.contact_phone !== 'string' ||
    !row.contact_phone.trim()
  ) {
    throw new Error('এই সেবাদাতার যোগাযোগের তথ্য এখন পাওয়া যাচ্ছে না।');
  }

  return { name: row.provider_name, phone: row.contact_phone };
}
