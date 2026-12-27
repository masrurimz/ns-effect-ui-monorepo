ALTER TABLE "approvals" ADD COLUMN "context" jsonb DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "approvals" ADD COLUMN "hierarchy" text;