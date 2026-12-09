CREATE TABLE IF NOT EXISTS contract_review_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 request_id uuid NOT NULL, title text NOT NULL, excerpt text NOT NULL, party text NOT NULL, jurisdiction text NOT NULL,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','completed','failed','cancelled')),
 stage integer NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 3), results jsonb NOT NULL DEFAULT '[]',
 lease_token uuid, lease_until timestamptz, error_code text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS contract_review_jobs_request_idx ON contract_review_jobs(user_id,request_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS contract_review_jobs_queue_idx ON contract_review_jobs(status,created_at);
