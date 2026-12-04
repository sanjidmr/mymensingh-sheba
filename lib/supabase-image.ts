export function getSupabaseImageUrl(
  src: string,
  width: number,
  quality = 85,
  resize: 'cover' | 'contain' = 'contain'
): string {
  if (!src) return '';

  try {
    const url = new URL(src);
    if (
      url.protocol !== 'https:' ||
      !url.hostname.endsWith('.supabase.co') ||
      !url.pathname.includes('/storage/v1/object/public/')
    ) {
      return src;
    }

    url.pathname = url.pathname.replace(
      '/storage/v1/object/public/',
      '/storage/v1/render/image/public/'
    );
    url.searchParams.set('width', String(width));
    url.searchParams.set('quality', String(quality));
    url.searchParams.set('resize', resize);
    url.searchParams.set('format', 'webp');
    return url.toString();
  } catch {
    return src;
  }
}
