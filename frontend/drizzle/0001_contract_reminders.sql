CREATE TABLE "contract_reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"deadline" text NOT NULL,
	"notify_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"claimed_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "contract_reminders" ADD CONSTRAINT "contract_reminders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agd_reminders_due_idx" ON "contract_reminders" USING btree ("notify_at","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "agd_reminders_unique" ON "contract_reminders" USING btree ("user_id","deadline","notify_at");