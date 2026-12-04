// Paths that are neither a route nor a file in public/: missing assets 404, unknown pages go home
// (the same answers the plain Node server gives).
import { handleWeb } from '../../server/web.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export { handleWeb as GET };
