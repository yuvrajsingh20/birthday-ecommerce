import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep file tracing inside this repo (avoids picking up a parent package-lock.json).
  outputFileTracingRoot: root,
  // Same pin for Turbopack / Vercel root detection.
  turbopack: { root },
  // Include content + public shells in every serverless function that runs the Node router.
  outputFileTracingIncludes: {
    '/api/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/g/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/m/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/u/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/*': ['./content/**/*', './public/**/*', './server/**/*'],
  },
  // NFT otherwise pulls the whole tree (including .git and a vanished .next/lock),
  // which makes Vercel post-build fail with ENOENT on .next/lock.
  outputFileTracingExcludes: {
    '*': [
      './.git/**/*',
      './.agents/**/*',
      './.claude/**/*',
      './.cursor/**/*',
      './.devin/**/*',
      './.vercel/**/*',
      './data/**/*',
      './tests/**/*',
      './scripts/**/*',
      './docs/**/*',
      './Bday-Wish.mp4',
      './.env',
      './.env.*',
    ],
  },
  // Server code imports Node built-ins; keep them external.
  serverExternalPackages: ['@prisma/client', 'prisma'],
  // Next serves files in public/ before the catch-all route reaches the Node router, so the
  // router's own 301s for these app shells (server/site/index.js) never run on Vercel. Without
  // these, /birthday.html, /demo.html and /gift.html answer 200 with no canonical and no noindex:
  // crawlable duplicates of /birthday and /demo. Redirects are checked before public/ files.
  async redirects() {
    return [
      { source: '/birthday.html', destination: '/birthday', permanent: true },
      { source: '/birthday-website', destination: '/', permanent: true },
      { source: '/birthday-website/', destination: '/', permanent: true },
      { source: '/demo.html', destination: '/demo', permanent: true },
      { source: '/gift.html', destination: '/', permanent: true },
      { source: '/recap.html', destination: '/yearly-recap/make', permanent: true },
      { source: '/mixtape.html', destination: '/mixtape-recap/make', permanent: true },
      { source: '/apology.html', destination: '/apology-card/make', permanent: true },
      { source: '/series.html', destination: '/wishflix/make', permanent: true },
      { source: '/period.html', destination: '/period-card/make', permanent: true },
      { source: '/wedding.html', destination: '/wedding-invitation/make', permanent: true },
      { source: '/secret.html', destination: '/secret', permanent: true },
      { source: '/secrete', destination: '/secret', permanent: true },
      { source: '/secrete/', destination: '/secret', permanent: true },
    ];
  },
  // Pages that must stay reachable but never be indexed. /invoice.html is linked from the builder;
  // /dev/ is the local film harness (the Node router 404s it in production, Next serves it anyway).
  //
  // Versioned assets: the templates write /img|/fonts|/css|/js URLs as ?v=<content hash>
  // (server/site/layout.js asset()), and the Node router caches those for a year
  // (server/routes.js). On Vercel, public/ files are served before the router and came back with
  // "max-age=0, must-revalidate", so mirror the router here. Only URLs that carry ?v= match;
  // unversioned files (og image, builder files) keep the default revalidation.
  async headers() {
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    const immutable = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
    const versioned = ['img', 'fonts', 'css', 'js', 'audio', 'video'].map((dir) => ({
      source: `/${dir}/:path*`,
      has: [{ type: 'query', key: 'v' }],
      headers: immutable,
    }));
    return [
      ...versioned,
      // Self-hosted font files keep stable names; safe to cache hard without ?v=.
      { source: '/fonts/:path*', headers: immutable },
      { source: '/css/fonts.css', headers: immutable },
      // Browsers hit /favicon.ico on every page; keep it on the CDN, not a serverless function.
      {
        source: '/favicon.ico',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      { source: '/dev/:path*', headers: noindex },
      { source: '/invoice.html', headers: noindex },
      { source: '/secret', headers: noindex },
      { source: '/secret.html', headers: noindex },
      { source: '/thank-you', headers: noindex },
    ];
  },
};

export default nextConfig;
