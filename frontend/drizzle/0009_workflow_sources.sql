ALTER TABLE tabular_reviews ADD COLUMN builtin_workflow_id text;
--> statement-breakpoint
ALTER TABLE tabular_reviews ADD CONSTRAINT tabular_reviews_single_workflow
  CHECK (workflow_id IS NULL OR builtin_workflow_id IS NULL);
--> statement-breakpoint
ALTER TABLE chat_messages ADD COLUMN workflow jsonb;
