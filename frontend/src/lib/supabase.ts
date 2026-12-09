import { serverQueries } from "@/db/queries";

export function createServerSupabase() {
  return serverQueries;
}

export type SupabaseClient = ReturnType<typeof createServerSupabase>;
