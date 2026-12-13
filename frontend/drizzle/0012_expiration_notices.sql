-- Day zero records the actual downgrade. Existing Explorer users with old
-- invoices must not receive a new expiration notice on deployment.
ALTER TABLE subscription_reminders
    DROP CONSTRAINT subscription_reminders_days_before_check,
    ADD CONSTRAINT subscription_reminders_days_before_check CHECK (days_before IN (7, 1, 0));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION agd_expire_term(account_id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    -- Serialize with credit reservations and payment callbacks. Recheck after waiting.
    PERFORM pg_advisory_xact_lock(hashtext('chat-credit:' || account_id::text));
    WITH expired AS (
        UPDATE user_profiles p
        SET tier = 'Explorer', monthly_ai_limit = NULL, message_credits_used = 0,
            credits_reset_date = (date_trunc('month', clock_timestamp() AT TIME ZONE 'UTC')
                                  + interval '1 month') AT TIME ZONE 'UTC',
            updated_at = clock_timestamp()
        FROM agd_latest_terms t
        WHERE p.user_id = account_id AND t.user_id = p.user_id
          AND p.tier IN ('Business', 'Founder Pro') AND p.tier = t.tier
          AND t.current_period_end <= clock_timestamp()
        RETURNING t.id
    )
    INSERT INTO subscription_reminders(subscription_id, days_before, retry_at)
    SELECT id, 0, now() FROM expired
    ON CONFLICT DO NOTHING;
END;
$$;
--> statement-breakpoint
CREATE VIEW agd_expired_terms AS
SELECT t.* FROM agd_latest_terms t
JOIN subscription_reminders r ON r.subscription_id = t.id AND r.days_before = 0
JOIN user_profiles p ON p.user_id = t.user_id
WHERE p.tier = 'Explorer' AND p.account_status = 'active'
  AND t.current_period_end <= now();
--> statement-breakpoint
CREATE VIEW agd_subscription_notices AS
SELECT * FROM agd_due_renewals
UNION ALL
SELECT t.id, t.user_id, t.provider, t.tier, t.current_period_end, u.email, 0 AS days_before
FROM agd_expired_terms t JOIN users u ON u.id = t.user_id
WHERE u.email_verified_at IS NOT NULL;
