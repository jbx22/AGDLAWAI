CREATE UNIQUE INDEX agd_bank_ref ON subscriptions(provider_invoice_id) WHERE provider='alrajhi';
--> statement-breakpoint
CREATE UNIQUE INDEX agd_open_transfer ON subscriptions(user_id) WHERE provider='alrajhi' AND status='pending';
--> statement-breakpoint
CREATE OR REPLACE VIEW agd_latest_terms AS
SELECT DISTINCT ON (user_id) user_id, id, provider, tier, current_period_end
FROM subscriptions
WHERE (provider IN ('moyasar','alrajhi') AND status IN ('active','paid'))
   OR (provider = 'moyasar_test' AND status = 'test_paid')
ORDER BY user_id,created_at DESC,id DESC;
