/**
 * Next.js shell around the existing app: public/ is served as-is (HTML, ES modules, CSS, media), and
 * app/**\/route.js hands /api, /g, /m and /u to the shared router in server/routes.js.
 */
import { securityHeaders } from './server/http.js';

const isProd = process.env.NODE_ENV === 'production';

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return {
      // Before public/ files and routes, so "/" is the static builder page.
      beforeFiles: [
        { source: '/', destination: '/index.html' },
        { source: '/birthday', destination: '/index.html' },
        // Dev tools stay local, as on the Node server.
        ...(isProd ? [{ source: '/dev/:path*', destination: '/api/not-found' }] : []),
      ],
    };
  },
  async headers() {
    return [
      { source: '/:path*', headers: Object.entries(securityHeaders()).map(([key, value]) => ({ key, value })) },
      // Media is cached for a day; HTML, JS and CSS revalidate on every load (the default).
      { source: '/:dir(img|audio|video|fonts)/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] },
    ];
  },
  // The gift page template is read at runtime, so it has to ship with the server function.
  outputFileTracingIncludes: {
    '/g/[id]': ['./public/gift.html'],
  },
  // Local data and media never belong in a server function.
  outputFileTracingExcludes: {
    '*': ['./data/**', './Bday-Wish.mp4', './public/video/**', './public/audio/**', './public/dev/**', './tests/**'],
  },
};

export default nextConfig;
