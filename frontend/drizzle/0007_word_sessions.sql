CREATE TABLE word_sessions (
    digest text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    challenge text,
    expires_at timestamptz NOT NULL,
    CHECK (challenge IS NULL OR length(challenge) = 43)
);
--> statement-breakpoint
CREATE INDEX word_sessions_expiry_idx ON word_sessions(expires_at);
