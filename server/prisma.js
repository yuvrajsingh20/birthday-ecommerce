/**
 * Shared Prisma client. Only constructed when DATABASE_URL is set (Postgres / Supabase).
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

export function getPrisma() {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForPrisma.__birthdayPrisma) {
    globalForPrisma.__birthdayPrisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });
  }
  return globalForPrisma.__birthdayPrisma;
}
