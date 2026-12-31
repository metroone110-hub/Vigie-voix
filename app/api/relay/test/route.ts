import { NextRequest, NextResponse } from 'next/server';
import {
  buildGo2RtcUrls,
  classifyRelayError,
  isPublicHttpsHost,
} from '@/lib/relay';

interface RelayTestBody {
  relayUrl?: string;
  streamName?: string;
}

export async function POST(req: NextRequest) {
  let body: RelayTestBody;
  try {
    body = (await req.json()) as RelayTestBody;
  } catch {
    return NextResponse.json(
      { ok: false, errorMessage: 'Relais éteint' },
      { status: 400 }
    );
  }

  const relayUrl = typeof body.relayUrl === 'string' ? body.relayUrl : '';
  const streamName =
    typeof body.streamName === 'string' && body.streamName.trim()
      ? body.streamName.trim().slice(0, 64)
      : 'camera';

  const urls = buildGo2RtcUrls(relayUrl, streamName);
  if (!urls) {
    return NextResponse.json(
      { ok: false, errorMessage: 'Relais éteint' },
      { status: 400 }
    );
  }

  // Block loopback, private LAN, and link-local addresses on server-side checks
  if (!isPublicHttpsHost(urls.baseUrl)) {
    return NextResponse.json(
      { ok: false, errorMessage: 'Relais éteint' },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(urls.snapshotUrl, {
      method: 'GET',
      signal: controller.signal,
      redirect: 'manual',
      headers: { Accept: 'image/jpeg,image/png,*/*' },
    });

    // Cloudflare Access login redirects (302/303) indicate auth is required
    if (res.status >= 300 && res.status < 400) {
      return NextResponse.json({
        ok: false,
        errorMessage: 'Mot de passe refusé',
      });
    }

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      return NextResponse.json({
        ok: false,
        errorMessage: classifyRelayError({ status: res.status, bodyText }),
      });
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return NextResponse.json({
        ok: false,
        errorMessage: contentType.toLowerCase().includes('text/html')
          ? 'Mot de passe refusé'
          : 'Caméra introuvable',
      });
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 5_000_000) {
      return NextResponse.json({
        ok: false,
        errorMessage: 'Caméra introuvable',
      });
    }

    const base64 = Buffer.from(arrayBuf).toString('base64');
    const mime = contentType.split(';')[0].trim() || 'image/jpeg';

    return NextResponse.json({
      ok: true,
      snapshotDataUrl: `data:${mime};base64,${base64}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    return NextResponse.json({
      ok: false,
      errorMessage: classifyRelayError({ networkError: true, bodyText: msg }),
    });
  } finally {
    clearTimeout(timeout);
  }
}
