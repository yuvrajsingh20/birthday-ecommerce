// Every /api/* request goes through the shared router (server/routes.js).
import { handleWeb } from '../../../server/web.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export { handleWeb as GET, handleWeb as POST, handleWeb as PUT, handleWeb as PATCH, handleWeb as DELETE };
