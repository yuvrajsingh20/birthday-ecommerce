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
};

export default nextConfig;
