/**
 * Edge gate: stop scanner noise before it wakes the 50MB+ Node catch-all.
 * Keep this as middleware (Edge), not proxy.js — proxy runs on Node and
 * would still bill as a heavy function invocation.
 */
import { NextResponse } from 'next/server';

/**
 * Retired hosts that serve nothing, so domain bots can be answered at the Edge. Only add a host here
 * once it no longer serves the site. wishora.store is the live production domain and must not be
 * parked (a parked host returns 404 for every request).
 */
const PARKED = new Set([]);

/** Paths bots probe on every public host. Plain 404 — no HTML, no DB. */
const PROBE =
  /^\/(?:wp-admin|wp-login\.php|xmlrpc\.php|wordpress|wlwmanifest\.xml|phpmyadmin|admin\.php|\.env(?:\..*)?|\.git(?:\/.*)?|cgi-bin|vendor\/phpunit|actuator|owa|HNAP1|sdk)(?:\/|$)/i;

export function middleware(request) {
  const host = (request.headers.get('host') || '').split(':')[0].toLowerCase();
  const { pathname } = request.nextUrl;

  // Parked domain: tiny edge response so scanners never hit Node.
  if (PARKED.has(host)) {
    return new NextResponse('Not found', {
      status: 404,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=3600',
        'x-robots-tag': 'noindex, nofollow',
      },
    });
  }

  if (PROBE.test(pathname)) {
    return new NextResponse('Not found', {
      status: 404,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=86400',
        'x-robots-tag': 'noindex',
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  // Skip static assets already on the CDN.
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|img/|fonts/|css/|js/|audio/|video/).*)',
  ],
};
