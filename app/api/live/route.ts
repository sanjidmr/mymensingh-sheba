import { unstable_cache } from 'next/cache';
import { fetchPrayers, fetchWeather, LIVE_FRESHNESS_MS, todayDdMmYyyy } from '@/lib/mymensingh-live';

const revalidateSeconds = Math.floor(LIVE_FRESHNESS_MS / 1000);

export async function GET(request: Request) {
  const type = new URL(request.url).searchParams.get('type');
  if (type !== 'prayers' && type !== 'weather') {
    return Response.json({ error: 'তথ্যের ধরন সঠিক নয়।' }, { status: 400 });
  }

  try {
    if (type === 'weather') {
      const getCachedWeather = unstable_cache(
        () => fetchWeather(),
        ['mymensingh-live-weather'],
        { revalidate: revalidateSeconds },
      );
      return Response.json({ weather: await getCachedWeather() });
    }

    const now = Date.now();
    const prayerDate = todayDdMmYyyy(now);
    const getCachedPrayers = unstable_cache(
      () => fetchPrayers(now),
      ['mymensingh-live-prayers', prayerDate],
      { revalidate: revalidateSeconds },
    );
    return Response.json(await getCachedPrayers());
  } catch (error) {
    console.error(`Live ${type} data fetch failed:`, error);
    return Response.json(
      { error: type === 'weather' ? 'আবহাওয়ার তথ্য পাওয়া যাচ্ছে না।' : 'নামাজের সময় পাওয়া যাচ্ছে না।' },
      { status: 503 },
    );
  }
}
