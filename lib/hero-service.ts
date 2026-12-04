import { createClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { fetchWithTimeout, isAbortError } from './fetch-with-timeout';

const HERO_SLIDES_TIMEOUT_MS = 45_000;

/**
 * Public read of the hero carousel.
 *
 * The homepage hero used to be a hardcoded array of four images. It is now
 * backed by the `hero_slides` table so the admin panel can reorder, replace and
 * disable slides. The hardcoded array remains for an empty table or an
 * unconfigured preview; a failed configured lookup is surfaced instead.
 *
 * Returns `null` when the table is empty or Supabase is unconfigured.
 */
export interface PublicHeroSlide {
  image: string;
  caption: string;
  title?: string;
  subtitle?: string;
  description?: string;
}

const readPublicHeroSlides = unstable_cache(async (): Promise<PublicHeroSlide[] | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  const client = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => fetchWithTimeout(input, init, HERO_SLIDES_TIMEOUT_MS + 5_000),
    },
  });

  try {
    const { data, error } = await client
      .from('hero_slides')
      .select('image_url, caption_bn, title_bn, subtitle_bn, description_bn')
      .eq('is_enabled', true)
      .order('sort_order', { ascending: true })
      .limit(20);

    if (error) throw error;
    if (!Array.isArray(data) || data.length === 0) return null;

    return data.map((row) => ({
      image: row.image_url,
      caption: row.title_bn ?? row.caption_bn ?? '',
      title: row.title_bn ?? row.caption_bn ?? '',
      subtitle: row.subtitle_bn ?? '',
      description: row.description_bn ?? '',
    }));
  } catch (error) {
    console.error(JSON.stringify({
      event: 'hero_slides.lookup_failed',
      reason: isAbortError(error)
        ? 'timeout'
        : error instanceof Error
          ? error.message
          : String(error),
    }));
    throw error;
  }
}, ['public-hero-slides-v1'], { revalidate: 120, tags: ['hero-slides'] });

export const fetchPublicHeroSlides = cache(readPublicHeroSlides);