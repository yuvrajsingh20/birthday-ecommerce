// A gift's photos (only while the gift is active).
import { handleWeb } from '../../../../server/web.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export { handleWeb as GET };
