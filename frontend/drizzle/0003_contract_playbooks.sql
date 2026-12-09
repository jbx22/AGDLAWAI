CREATE TABLE IF NOT EXISTS "contract_playbooks" (
"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
"title" text NOT NULL, "jurisdiction" text NOT NULL, "party" text NOT NULL,
"preferred" text NOT NULL, "unacceptable" text NOT NULL, "fallback" text NOT NULL,
"created_at" timestamptz NOT NULL DEFAULT now(), "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contract_playbooks_user_idx" ON "contract_playbooks" ("user_id");
