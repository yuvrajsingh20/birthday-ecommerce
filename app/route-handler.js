/**
 * Shared Next.js App Router entry that forwards every method to the Node router bridge.
 */
import { handleWeb } from '../server/web-adapter.js';

async function run(request) {
  return handleWeb(request);
}

export const GET = run;
export const POST = run;
export const PUT = run;
export const PATCH = run;
export const DELETE = run;
export const HEAD = run;
export const OPTIONS = run;
