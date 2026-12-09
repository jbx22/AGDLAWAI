CREATE TABLE IF NOT EXISTS "project_integrity_exports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "manifest_sha256" text NOT NULL CHECK ("manifest_sha256" ~ '^[0-9a-f]{64}$'),
  "document_count" integer NOT NULL CHECK ("document_count" >= 0),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_integrity_exports_project_idx" ON "project_integrity_exports" ("project_id","created_at");
