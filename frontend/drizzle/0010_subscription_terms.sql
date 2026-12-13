-- A newer settled invoice supersedes the previous term. Keep historical invoices
-- paid for accounting and replay protection even after access ends.
CREATE INDEX subscriptions_latest_term_idx ON subscriptions (user_id, created_at DESC, id DESC)
WHERE (provider = 'moyasar' AND status IN ('active', 'paid'))
   OR (provider = 'moyasar_test' AND status = 'test_paid');
--> statement-breakpoint
CREATE VIEW agd_latest_terms AS
SELECT DISTINCT ON (user_id) user_id, id, provider, tier, current_period_end
FROM subscriptions
WHERE (provider = 'moyasar' AND status IN ('active', 'paid'))
   OR (provider = 'moyasar_test' AND status = 'test_paid')
ORDER BY user_id, created_at DESC, id DESC;
--> statement-breakpoint
CREATE FUNCTION agd_expire_term(account_id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    -- Serialize with credit reservations and payment callbacks. Recheck after waiting.
    PERFORM pg_advisory_xact_lock(hashtext('chat-credit:' || account_id::text));
    UPDATE user_profiles p
    SET tier = 'Explorer', monthly_ai_limit = NULL, message_credits_used = 0,
        credits_reset_date = (date_trunc('month', clock_timestamp() AT TIME ZONE 'UTC')
                              + interval '1 month') AT TIME ZONE 'UTC',
        updated_at = clock_timestamp()
    FROM agd_latest_terms t
    WHERE p.user_id = account_id AND t.user_id = p.user_id
      AND p.tier IN ('Business', 'Founder Pro') AND p.tier = t.tier
      AND t.current_period_end <= clock_timestamp();
END;
$$;
