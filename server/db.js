/**
 * Prisma client for gifts and the payment-order index (Postgres, e.g. Supabase).
 * Enabled when DATABASE_URL is a real connection string; without one the store keeps gifts as JSON
 * files under DATA_DIR, which is only possible on a host with a persistent disk.
 */
import { config } from './config.js';

export const dbEnabled = config.database.enabled;

/** One client per process, also across Next dev reloads: every client opens its own pool. */
export async function db() {
  if (!dbEnabled) throw new Error('DATABASE_URL is not set');
  if (!globalThis.__giftPrisma) {
    globalThis.__giftPrisma = (async () => {
      const mod = await import('@prisma/client'); // loaded only when used: disk mode needs no generated client
      const PrismaClient = mod.PrismaClient || (mod.default && mod.default.PrismaClient);
      return new PrismaClient({ log: ['warn', 'error'] });
    })().catch((err) => {
      globalThis.__giftPrisma = null;
      throw err;
    });
  }
  return globalThis.__giftPrisma;
}
