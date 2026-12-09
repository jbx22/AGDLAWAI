/**
 * Dual database client — provides both Drizzle (for backward compat) and
 * a real Supabase admin client (for new code).
 *
 * Drizzle reads DATABASE_URL from the environment.
 * Supabase reads SUPABASE_URL + SUPABASE_SECRET_KEY.
 */

import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Drizzle client (legacy — for files not yet converted)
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

// ---------------------------------------------------------------------------
// Supabase admin client (new code)
// ---------------------------------------------------------------------------

// The legacy REST routes are not yet backed by generated Supabase Database types.
// Keep their dynamic schema explicit until types are generated from the deployed DB.
let _supabaseClient: SupabaseClient<any> | null = null;

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SECRET_KEY!;

export function getSupabase(): SupabaseClient<any> {
  if (!_supabaseClient) {
    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error(
        "SUPABASE_URL and SUPABASE_SECRET_KEY environment variables must be set"
      );
    }
    _supabaseClient = createClient<any>(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }
  return _supabaseClient;
}

/**
 * New Supabase admin client — used by admin routes and any new code.
 */
export const supabase = new Proxy({} as SupabaseClient<any>, {
  get(_target, prop) {
    const real = getSupabase();
    const val = (real as any)[prop];
    if (typeof val === "function") return val.bind(real);
    return val;
  },
});
