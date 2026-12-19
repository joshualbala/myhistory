import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __db?: Db };

/**
 * Returns the database client. Neon URLs use Neon's HTTP driver (fast on Vercel);
 * any other Postgres URL (for example a local one) uses node-postgres.
 * Note: the Neon HTTP driver has no interactive transactions, so the app avoids them.
 */
export function getDb(): Db {
  if (globalForDb.__db) return globalForDb.__db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const isNeon = /\.neon\.tech\b|\.neon\.build\b/.test(url);
  const db = isNeon
    ? (drizzleNeon(neon(url), { schema }) as unknown as Db)
    : drizzlePg(new Pool({ connectionString: url, max: 5 }), { schema });
  globalForDb.__db = db;
  return db;
}

export { schema };
