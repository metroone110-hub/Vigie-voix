import { NextRequest, NextResponse } from 'next/server';
import {
  isBridgeConfigured,
  listBridgeEvents,
  verifyBridgeToken,
} from '@/lib/bridge-store';

export async function GET(req: NextRequest) {
  if (!isBridgeConfigured()) {
    return NextResponse.json({ configured: false, events: [] });
  }

  const token = req.headers.get('x-vigie-token');
  if (!verifyBridgeToken(token)) {
    return NextResponse.json(
      { configured: true, error: 'Jeton du relais requis.' },
      { status: 401 }
    );
  }

  const since = req.nextUrl.searchParams.get('since');
  const events = listBridgeEvents(since);

  return NextResponse.json({
    configured: true,
    events,
  });
}
