import { serverQueries } from "@/db/queries";

export function createServerQueries() {
  return serverQueries;
}

export type PostgresQueryClient = ReturnType<typeof createServerQueries>;
