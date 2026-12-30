CREATE TABLE "files" (
	"bytes" bytea NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" text,
	"ledger_path" text NOT NULL,
	"mime" text NOT NULL,
	"name" text NOT NULL,
	"org_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"size" integer NOT NULL,
	"tenant_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "files_pkey" PRIMARY KEY("tenant_id","id"),
	CONSTRAINT "files_size_max" CHECK ("size" <= 5242880),
	CONSTRAINT "files_size_non_negative" CHECK ("size" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"amount" bigint NOT NULL,
	"category" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" text,
	"description" text NOT NULL,
	"id" text,
	"issued_on" date NOT NULL,
	"ledger_path" text NOT NULL,
	"org_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"status" text NOT NULL,
	"supplier" text NOT NULL,
	"tenant_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_pkey" PRIMARY KEY("tenant_id","id"),
	CONSTRAINT "invoices_category" CHECK ("category" IN ('materials', 'labour')),
	CONSTRAINT "invoices_status" CHECK ("status" IN ('waiting', 'approved', 'rejected')),
	CONSTRAINT "invoices_amount_positive" CHECK ("amount" > 0 AND "amount" <= 9007199254740991),
	CONSTRAINT "invoices_decision" CHECK (("status" = 'waiting' AND "decided_by" IS NULL AND "decided_at" IS NULL) OR ("status" IN ('approved', 'rejected') AND "decided_by" IS NOT NULL AND "decided_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"archived_at" timestamp with time zone,
	"budget" bigint,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"ends_on" date,
	"ledger_path" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"org_id" text,
	"owner_id" text NOT NULL,
	"starts_on" date,
	"tenant_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "projects_pkey" PRIMARY KEY("tenant_id","org_id"),
	CONSTRAINT "projects_budget_non_negative" CHECK ("budget" IS NULL OR "budget" >= 0),
	CONSTRAINT "projects_date_range" CHECK ("starts_on" IS NULL OR "ends_on" IS NULL OR "ends_on" >= "starts_on")
);
--> statement-breakpoint
CREATE TABLE "user_alerts" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" text NOT NULL,
	"invoices" boolean DEFAULT true NOT NULL,
	"invites" boolean DEFAULT true NOT NULL,
	"tasks_due" boolean DEFAULT true NOT NULL,
	"tenant_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"user_id" text,
	CONSTRAINT "user_alerts_pkey" PRIMARY KEY("tenant_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "hue" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "files_tenant_org_idx" ON "files" ("tenant_id","org_id");--> statement-breakpoint
CREATE INDEX "files_ledger_path_idx" ON "files" ("ledger_path");--> statement-breakpoint
CREATE INDEX "files_tenant_ledger_path_idx" ON "files" ("tenant_id","ledger_path");--> statement-breakpoint
CREATE INDEX "invoices_tenant_org_idx" ON "invoices" ("tenant_id","org_id");--> statement-breakpoint
CREATE INDEX "invoices_ledger_path_idx" ON "invoices" ("ledger_path");--> statement-breakpoint
CREATE INDEX "invoices_tenant_ledger_path_idx" ON "invoices" ("tenant_id","ledger_path");--> statement-breakpoint
CREATE INDEX "projects_tenant_org_idx" ON "projects" ("tenant_id","org_id");--> statement-breakpoint
CREATE INDEX "projects_ledger_path_idx" ON "projects" ("ledger_path");--> statement-breakpoint
CREATE INDEX "projects_tenant_ledger_path_idx" ON "projects" ("tenant_id","ledger_path");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_tenant_org_fkey" FOREIGN KEY ("tenant_id","org_id") REFERENCES "orgs"("tenant_id","id");--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id");--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenant_org_fkey" FOREIGN KEY ("tenant_id","org_id") REFERENCES "orgs"("tenant_id","id");--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_decided_by_user_fkey" FOREIGN KEY ("decided_by") REFERENCES "user"("id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_org_fkey" FOREIGN KEY ("tenant_id","org_id") REFERENCES "orgs"("tenant_id","id");--> statement-breakpoint
ALTER TABLE "user_alerts" ADD CONSTRAINT "user_alerts_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id");--> statement-breakpoint
ALTER TABLE "orgs" ADD CONSTRAINT "orgs_hue" CHECK ("hue" IS NULL OR "hue" IN ('blue', 'honey', 'indigo', 'plum', 'slate', 'violet'));
--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "invoices" ALTER COLUMN "id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "invoices" ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "org_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_alerts" ALTER COLUMN "id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_alerts" ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "user_alerts" ALTER COLUMN "user_id" SET NOT NULL;
--> statement-breakpoint
GRANT ALL ON TABLE "files" TO ns_app;
--> statement-breakpoint
GRANT ALL ON TABLE "invoices" TO ns_app;
--> statement-breakpoint
GRANT ALL ON TABLE "projects" TO ns_app;
--> statement-breakpoint
GRANT ALL ON TABLE "user_alerts" TO ns_app;
--> statement-breakpoint
ALTER TABLE files ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE files FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE projects FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE user_alerts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE user_alerts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS files_tenant_isolation ON files;
--> statement-breakpoint
CREATE POLICY files_tenant_isolation ON files USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), ''));
--> statement-breakpoint
DROP POLICY IF EXISTS invoices_tenant_isolation ON invoices;
--> statement-breakpoint
CREATE POLICY invoices_tenant_isolation ON invoices USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), ''));
--> statement-breakpoint
DROP POLICY IF EXISTS projects_tenant_isolation ON projects;
--> statement-breakpoint
CREATE POLICY projects_tenant_isolation ON projects USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), ''));
--> statement-breakpoint
DROP POLICY IF EXISTS user_alerts_tenant_isolation ON user_alerts;
--> statement-breakpoint
CREATE POLICY user_alerts_tenant_isolation ON user_alerts USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), ''));