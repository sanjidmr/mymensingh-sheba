import { createClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { LAUNCH_SERVICES } from './services-data';
import { fetchWithTimeout } from './fetch-with-timeout';
import type { ServiceOverride, SiteContentOverrides } from './site-content';
import {
  SITE_CONTACT_EMAIL,
  SITE_CONTACT_PHONE,
  SITE_CONTACT_SOCIALS,
} from './site-contact.server';
import { isAbortError } from './fetch-with-timeout';

const OVERRIDE_KEYS = new Set([
  'homepage_sections',
  'launch_services',
  'service_seo',
  'site_contact',
  'announcement',
  'about_content',
  'founder_content',
  'faq_content',
  'footer_content',
  'seo',
]);

const SITE_CONTENT_TIMEOUT_MS = 45_000;
const SITE_CONTENT_ATTEMPTS = 3;

async function withSiteContentTimeout<T>(
  work: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < SITE_CONTENT_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SITE_CONTENT_TIMEOUT_MS);
    try {
      return await work(controller.signal);
    } catch (error) {
      if (!isTransientSiteContentFailure(error) || attempt === SITE_CONTENT_ATTEMPTS - 1) {
        console.error(JSON.stringify({
          event: 'site_content.override_lookup_failed',
          attempts: attempt + 1,
          reason: error instanceof Error ? error.message : String(error),
        }));
        throw error;
      }
    } finally {
      clearTimeout(timeoutId);
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }

  throw new Error('Public site content lookup exhausted retries.');
}

function isTransientSiteContentFailure(error: unknown): boolean {
  const status = error && typeof error === 'object' && 'status' in error
    ? Number(error.status)
    : undefined;
  const code = error && typeof error === 'object' && 'code' in error
    ? String(error.code)
    : '';
  const responseCode = /^\d{3}$/.test(code) ? Number(code) : status;
  const message = error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
  return isAbortError(error) ||
    error instanceof TypeError ||
    (responseCode !== undefined &&
      (responseCode === 408 || responseCode === 429 || responseCode >= 500)) ||
    /fetch(?: failed| error)|network|timeout|timed out|enotfound|econn|internal server error|bad gateway|service unavailable|gateway timeout|temporarily unavailable/i.test(message);
}

const readSiteContentOverrides = unstable_cache(async (): Promise<SiteContentOverrides> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required.');
    }
    return {};
  }

  const client = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => fetchWithTimeout(input, init, SITE_CONTENT_TIMEOUT_MS + 5_000),
    },
  });

  return withSiteContentTimeout(async (signal) => {
    const { data, error } = await client
      .from('platform_settings')
      .select('key, value')
      .in('key', Array.from(OVERRIDE_KEYS))
      .abortSignal(signal);

    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Supabase returned an invalid site content response.');

    const overrides: SiteContentOverrides = {};
    for (const row of data) {
      const value = row.value;
      if (!value || typeof value !== 'object') continue;

      switch (row.key) {
        case 'homepage_sections': {
          const obj = value as Record<string, unknown>;
          overrides.homepage_sections = {};
          for (const [key, val] of Object.entries(obj)) {
            overrides.homepage_sections[key] = val === true;
          }
          break;
        }
        case 'launch_services': {
          const knownSlugs = new Set(LAUNCH_SERVICES.map((service) => service.slug));
          overrides.launch_services = Array.isArray(value)
            ? value.flatMap((item): ServiceOverride[] => {
                if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
                const row = item as Record<string, unknown>;
                if (typeof row.slug !== 'string' || !knownSlugs.has(row.slug)) return [];
                const coverImage = typeof row.coverImage === 'string' &&
                  ((row.coverImage.startsWith('/') &&
                    !row.coverImage.startsWith('//') &&
                    !row.coverImage.includes('\\')) ||
                    /^https:\/\/\S+$/i.test(row.coverImage))
                  ? row.coverImage
                  : undefined;
                return [{
                  slug: row.slug,
                  ...(typeof row.hidden === 'boolean' ? { hidden: row.hidden } : {}),
                  ...(typeof row.nameBn === 'string' ? { nameBn: row.nameBn } : {}),
                  ...(typeof row.shortDesc === 'string' ? { shortDesc: row.shortDesc } : {}),
                  ...(coverImage !== undefined ? { coverImage } : {}),
                  ...(typeof row.sort_order === 'number' && Number.isInteger(row.sort_order)
                    ? { sort_order: row.sort_order }
                    : {}),
                }];
              })
            : [];
          break;
        }
        case 'service_seo': {
          const obj = value as Record<string, Record<string, unknown>>;
          if (!obj || typeof obj !== 'object') break;
          overrides.service_seo = {};
          for (const [slug, entry] of Object.entries(obj)) {
            if (!entry || typeof entry !== 'object') continue;
            const schemaType = entry.schemaType;
            const normalized = {
              seoTitle: typeof entry.seoTitle === 'string' ? entry.seoTitle : undefined,
              metaDescription: typeof entry.metaDescription === 'string' ? entry.metaDescription : undefined,
              focusKeyword: typeof entry.focusKeyword === 'string' ? entry.focusKeyword : undefined,
              secondaryKeywords: Array.isArray(entry.secondaryKeywords)
                ? entry.secondaryKeywords.filter((item): item is string => typeof item === 'string')
                : undefined,
              canonicalUrl: typeof entry.canonicalUrl === 'string' ? entry.canonicalUrl : undefined,
              customH1: typeof entry.customH1 === 'string' ? entry.customH1 : undefined,
              seoDescription: typeof entry.seoDescription === 'string' ? entry.seoDescription : undefined,
              ogTitle: typeof entry.ogTitle === 'string' ? entry.ogTitle : undefined,
              ogDescription: typeof entry.ogDescription === 'string' ? entry.ogDescription : undefined,
              twitterTitle: typeof entry.twitterTitle === 'string' ? entry.twitterTitle : undefined,
              twitterDescription: typeof entry.twitterDescription === 'string' ? entry.twitterDescription : undefined,
              imageAlt: typeof entry.imageAlt === 'string' ? entry.imageAlt : undefined,
              schemaType: schemaType === 'Service' || schemaType === 'LocalBusiness' || schemaType === 'Organization'
                ? schemaType as 'Service' | 'LocalBusiness' | 'Organization'
                : undefined,
              index: typeof entry.index === 'boolean' ? entry.index : undefined,
            };
            if (
              normalized.seoTitle || normalized.metaDescription || normalized.focusKeyword || normalized.canonicalUrl || normalized.customH1 || normalized.ogTitle || normalized.twitterTitle || normalized.index !== undefined
            ) {
              overrides.service_seo[slug] = normalized;
            }
          }
          break;
        }
        case 'site_contact': {
          const obj = value as {
            phone?: string | null;
            email?: string | null;
            officeAddress?: string | null;
            serviceAreaBn?: string | null;
            hoursBn?: string | null;
            socials?: { icon: string; labelBn: string; href: string | null }[];
          };
          overrides.site_contact = {
            phone: obj.phone ?? null,
            email: obj.email ?? null,
            officeAddress: obj.officeAddress ?? null,
            serviceAreaBn: obj.serviceAreaBn ?? null,
            hoursBn: obj.hoursBn ?? null,
            socials: obj.socials?.map((s) => ({
              icon: s.icon === 'messenger' ? 'messenger' : 'facebook',
              labelBn: s.labelBn,
              href: s.href && /^https:\/\/\S+$/i.test(s.href) ? s.href : null,
            })) ?? [],
          };
          break;
        }
        case 'announcement': {
          const obj = value as Record<string, unknown>;
          overrides.announcement = {
            enabled: obj.enabled === true,
            title: typeof obj.title === 'string' ? obj.title : '',
            body: typeof obj.body === 'string' ? obj.body : '',
            href: typeof obj.href === 'string' &&
              obj.href.startsWith('/') &&
              !obj.href.startsWith('//') &&
              !obj.href.includes('\\') ? obj.href : null,
            linkLabel: typeof obj.linkLabel === 'string' ? obj.linkLabel : null,
          };
          break;
        }
        case 'about_content': {
          const obj = value as Record<string, unknown>;
          overrides.about_content = {
            heading: typeof obj.heading === 'string' ? obj.heading : '',
            intro: typeof obj.intro === 'string' ? obj.intro : '',
          };
          break;
        }
        case 'founder_content': {
          const obj = value as Record<string, unknown>;
          const story = Array.isArray(obj.story)
            ? obj.story.filter((item): item is string => typeof item === 'string').slice(0, 3)
            : [];
          const imageUrl = typeof obj.imageUrl === 'string' &&
            ((obj.imageUrl.startsWith('/') && !obj.imageUrl.startsWith('//')) ||
              /^https:\/\/\S+$/i.test(obj.imageUrl))
            ? obj.imageUrl
            : null;
          overrides.founder_content = {
            name: typeof obj.name === 'string' ? obj.name : '',
            designation: typeof obj.designation === 'string' ? obj.designation : '',
            imageUrl,
            sectionHeading: typeof obj.sectionHeading === 'string' ? obj.sectionHeading : '',
            story: [story[0] ?? '', story[1] ?? '', story[2] ?? ''],
            quote: typeof obj.quote === 'string' ? obj.quote : '',
          };
          break;
        }
        case 'faq_content': {
          overrides.faq_content = Array.isArray(value)
            ? value.filter((item): item is { question: string; answer: string } => (
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as Record<string, unknown>).question === 'string' &&
                typeof (item as Record<string, unknown>).answer === 'string'
              ))
            : [];
          break;
        }
        case 'footer_content': {
          const obj = value as Record<string, unknown>;
          const validLinks = (items: unknown) => Array.isArray(items)
            ? items.filter((item): item is { label: string; href: string } => (
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as Record<string, unknown>).label === 'string' &&
                typeof (item as Record<string, unknown>).href === 'string' &&
                (item as Record<string, string>).href.startsWith('/') &&
                !(item as Record<string, string>).href.startsWith('//') &&
                !(item as Record<string, string>).href.includes('\\')
              ))
            : [];
          overrides.footer_content = {
            description: typeof obj.description === 'string' ? obj.description : '',
            companyLinks: validLinks(obj.companyLinks),
            supportLinks: validLinks(obj.supportLinks),
          };
          break;
        }
        case 'seo': {
          const obj = value as Record<string, unknown>;
          overrides.seo = {
            title: typeof obj.title === 'string' ? obj.title : '',
            description: typeof obj.description === 'string' ? obj.description : '',
            ogImage: typeof obj.ogImage === 'string' &&
              (obj.ogImage.startsWith('/') && !obj.ogImage.startsWith('//') ||
                /^https:\/\/\S+$/i.test(obj.ogImage)) ? obj.ogImage : null,
          };
          break;
        }
      }
    }

    return overrides;
  });
}, ['public-site-content-overrides-v1'], { revalidate: 120, tags: ['site-content'] });

export const getSiteContentOverrides = cache(readSiteContentOverrides);

export async function getServiceSeoEntry(slug: string) {
  const overrides = await getSiteContentOverrides();
  return overrides.service_seo?.[slug];
}

export const getSiteContentForViewer = cache(async (): Promise<SiteContentOverrides> => {
  const overrides = await getSiteContentOverrides();
  const contact = overrides.site_contact;

  return {
    ...overrides,
    site_contact: {
      ...contact,
      phone: contact?.phone ?? SITE_CONTACT_PHONE,
      email: contact?.email ?? SITE_CONTACT_EMAIL,
      socials:
        contact?.socials && contact.socials.length > 0
          ? contact.socials
          : SITE_CONTACT_SOCIALS,
    },
  };
});
