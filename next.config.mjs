import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep file tracing inside this repo (avoids picking up a parent package-lock.json).
  outputFileTracingRoot: root,
  // Include content + public shells in every serverless function that runs the Node router.
  outputFileTracingIncludes: {
    '/api/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/g/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/m/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/u/**/*': ['./content/**/*', './public/**/*', './server/**/*'],
    '/*': ['./content/**/*', './public/**/*', './server/**/*'],
  },
  // Server code imports Node built-ins; keep them external.
  serverExternalPackages: ['@prisma/client', 'prisma'],
};

export default nextConfig;
