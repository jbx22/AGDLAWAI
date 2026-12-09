import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
export { serverQueries as supabase } from "./queries";

// ---------------------------------------------------------------------------
// Shared PostgreSQL client
// ---------------------------------------------------------------------------

let _drizzleDb: ReturnType<typeof drizzle> | null = null;
let _pgClient: ReturnType<typeof postgres> | null = null;

export function getDrizzleDb() {
  if (!_drizzleDb) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL environment variable is not set");
    }
    _pgClient = postgres(process.env.DATABASE_URL, {
      max: 5,
      prepare: false,
      ssl: process.env.DATABASE_URL.includes("sslmode=disable")
        ? false
        : "require",
    });
    _drizzleDb = drizzle(_pgClient, { schema });
  }
  return _drizzleDb;
}

/**
 * Legacy Drizzle db — used by routes not yet migrated to Supabase.
 */
export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(_target, prop) {
    const real = getDrizzleDb();
    const val = (real as any)[prop];
    if (typeof val === "function") return val.bind(real);
    return val;
  },
});
