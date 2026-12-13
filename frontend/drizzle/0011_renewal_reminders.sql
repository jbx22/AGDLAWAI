CREATE TABLE subscription_reminders (
    subscription_id uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
    days_before smallint NOT NULL CHECK (days_before IN (7, 1)),
    retry_at timestamptz NOT NULL,
    sent_at timestamptz,
    PRIMARY KEY (subscription_id, days_before)
);
--> statement-breakpoint
-- Only the latest settled term can prompt a renewal. Never send a stale weekly
-- reminder in the final day, including after downtime or a failed delivery.
CREATE VIEW agd_due_renewals AS
SELECT t.id, t.user_id, t.provider, t.tier, t.current_period_end, u.email,
       CASE WHEN t.current_period_end <= now() + interval '24 hours' THEN 1 ELSE 7 END AS days_before
FROM agd_latest_terms t
JOIN users u ON u.id = t.user_id
JOIN user_profiles p ON p.user_id = t.user_id AND p.tier = t.tier
WHERE p.account_status = 'active' AND u.email_verified_at IS NOT NULL
  AND t.tier IN ('Business', 'Founder Pro')
  AND ((t.current_period_end > now() AND t.current_period_end <= now() + interval '24 hours')
    OR (t.current_period_end > now() + interval '144 hours' AND t.current_period_end <= now() + interval '168 hours'));
