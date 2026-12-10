ALTER TABLE chat_messages
    ADD COLUMN generation_state text CHECK (generation_state IN ('running', 'completed', 'interrupted')),
    ADD COLUMN generation_updated_at timestamptz,
    ADD COLUMN request_id uuid;
--> statement-breakpoint
CREATE UNIQUE INDEX chat_generation_request_idx ON chat_messages(chat_id, request_id) WHERE request_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX chat_one_running_generation_idx ON chat_messages(chat_id) WHERE generation_state = 'running';
