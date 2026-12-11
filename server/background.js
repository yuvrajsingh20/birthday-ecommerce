/**
 * Work that must not hold up the response, but must not be cut off either: purchase reports to
 * Meta and Google, and the buyer's receipt email.
 *
 * On Vercel a function can be frozen as soon as its response is sent, taking unfinished promises
 * with it. Next's after() keeps it running until the task ends (up to the route's max duration).
 * Outside a Next request (`node server/index.js`, the admin CLI, unit tests) after() throws, and
 * the task simply runs in the background.
 */
// The file path (with .js): plain Node can't resolve the bare 'next/server' (next has no exports map).
import { after } from 'next/server.js';

let warned = false;

export function runAfterResponse(task, label = 'task') {
  const run = () => Promise.resolve()
    .then(task)
    .catch((err) => console.warn(`[background] ${label} failed:`, (err && err.message) || err));
  try {
    after(run);
  } catch {
    if (!warned) { warned = true; console.log('[background] not inside a Next.js request: tasks run without after()'); }
    run();
  }
}
