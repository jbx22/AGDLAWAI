-- Verified requests are durable; no customer data is deleted by this migration.
CREATE TABLE account_erasure_requests (
 user_id uuid PRIMARY KEY,
 receipt_hash text UNIQUE,
 challenge_hash text NOT NULL,
 nonce uuid NOT NULL,
 attempts integer NOT NULL DEFAULT 0,
 requested_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 verified_at timestamptz,
 status text NOT NULL CHECK (status IN ('challenge','queued','review','complete')),
 reason text,
 review_at timestamptz,
 review_basis text,
 completed_at timestamptz
);
--> statement-breakpoint
CREATE TABLE erased_account_invoices (
 provider text NOT NULL,
 invoice_id text NOT NULL,
 amount_cents integer NOT NULL,
 currency text NOT NULL,
 plan_id text NOT NULL,
 paid_at timestamptz NOT NULL,
 retention_review_at timestamptz NOT NULL DEFAULT now()+interval '6 years',
 needs_reconciliation boolean NOT NULL DEFAULT false,
 PRIMARY KEY(provider, invoice_id)
);
--> statement-breakpoint
-- A request is the write fence; a completed request has no identity except an opaque random ID.
-- Block late writes in owner-scoped tables, including text owner IDs without foreign keys.
CREATE FUNCTION agd_erasure_fence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id text; pending_reason text;
BEGIN
 owner_id := to_jsonb(NEW)->>TG_ARGV[0];
 IF owner_id IS NULL THEN RETURN NEW; END IF;
 IF owner_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
  PERFORM pg_advisory_xact_lock_shared(hashtext('agd-erasure:' || owner_id));
  SELECT coalesce(reason,'queued') INTO pending_reason FROM account_erasure_requests
    WHERE user_id=owner_id::uuid AND status<>'challenge' AND reason IS DISTINCT FROM 'privileged_account';
  IF pending_reason IS NOT NULL THEN
   -- Handover permits removing existing collaborators only, not adding new content or members.
   IF pending_reason='shared_handover' AND TG_OP='UPDATE' AND TG_TABLE_NAME IN ('projects','tabular_reviews') THEN
    IF (to_jsonb(NEW)-'shared_with'-'updated_at')=(to_jsonb(OLD)-'shared_with'-'updated_at')
       AND (to_jsonb(NEW)->'shared_with') <@ (to_jsonb(OLD)->'shared_with') THEN RETURN NEW; END IF;
   END IF;
   RAISE EXCEPTION 'Account deletion is pending or complete' USING ERRCODE='55000';
  END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
DO $$ DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['projects','project_subfolders','documents','workflows','hidden_workflows','chats','tabular_reviews','tabular_review_chats','user_api_keys','trial_challenges','contract_reminders','contract_playbooks','project_integrity_exports','contract_review_jobs','word_sessions'] LOOP
 EXECUTE format('CREATE TRIGGER account_erasure_fence BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION agd_erasure_fence(%L)', t, 'user_id');
 END LOOP;
 CREATE TRIGGER account_erasure_fence BEFORE INSERT OR UPDATE ON workflow_shares FOR EACH ROW EXECUTE FUNCTION agd_erasure_fence('shared_by_user_id');
END $$;

--> statement-breakpoint
CREATE TABLE account_checkout_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 invoice_id text,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','settled','closed')),
 created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX account_checkout_attempts_owner_idx ON account_checkout_attempts(user_id,status);

--> statement-breakpoint
ALTER TABLE users ADD COLUMN auth_revoked_at timestamptz;

--> statement-breakpoint
CREATE FUNCTION agd_handover_no_cascade() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(select 1 from account_erasure_requests where user_id::text=OLD.user_id and reason='shared_handover' and status='review') THEN
  RAISE EXCEPTION 'Use reviewed handover instead of cascading deletion' USING ERRCODE='55000';
 END IF;
 RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER agd_handover_no_cascade BEFORE DELETE ON projects FOR EACH ROW EXECUTE FUNCTION agd_handover_no_cascade();
CREATE TRIGGER agd_handover_no_cascade BEFORE DELETE ON tabular_reviews FOR EACH ROW EXECUTE FUNCTION agd_handover_no_cascade();
