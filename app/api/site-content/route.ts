import { NextResponse } from 'next/server';
import { getSiteContentForViewer } from '@/lib/site-content-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const overrides = await getSiteContentForViewer();
    return NextResponse.json(
      { overrides },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: 'site_content.request_failed',
      reason: error instanceof Error ? error.message : String(error),
    }));
    return NextResponse.json(
      { error: 'Site content is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }
}
