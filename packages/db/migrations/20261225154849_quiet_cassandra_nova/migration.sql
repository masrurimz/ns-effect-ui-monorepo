ALTER TABLE "seats" ALTER COLUMN "valid_from" SET DATA TYPE timestamp with time zone USING "valid_from" AT TIME ZONE 'UTC';--> statement-breakpoint
ALTER TABLE "seats" ALTER COLUMN "valid_to" SET DATA TYPE timestamp with time zone USING "valid_to" AT TIME ZONE 'UTC';--> statement-breakpoint
DROP FUNCTION tenant_members_by_user(text);--> statement-breakpoint
CREATE FUNCTION tenant_membership_rows_by_user(p_user_id text) RETURNS TABLE(tenant_id text, org_id text, role_key text, valid_from timestamptz, valid_to timestamptz, org_ends_at timestamptz) AS $func$
  SELECT s.tenant_id, s.org_id, s.role_key, s.valid_from, s.valid_to, o.ends_at FROM seats s JOIN orgs o ON o.tenant_id = s.tenant_id AND o.id = s.org_id WHERE s.user_id = p_user_id UNION ALL SELECT a.tenant_id, NULL, NULL, NULL, NULL, NULL FROM agents a WHERE a.id = p_user_id AND a.disabled_at IS NULL ORDER BY 1, 2
$func$ LANGUAGE sql SECURITY DEFINER SET search_path = public;--> statement-breakpoint
REVOKE ALL ON FUNCTION tenant_membership_rows_by_user(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION tenant_membership_rows_by_user(text) TO ns_app;
