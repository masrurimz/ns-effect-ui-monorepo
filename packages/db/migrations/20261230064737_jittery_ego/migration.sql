CREATE TABLE "sign_in_code_sends" (
	"email_hash" text PRIMARY KEY,
	"expires_at" timestamp NOT NULL,
	"sends" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
GRANT ALL ON TABLE "sign_in_code_sends" TO ns_app;
--> statement-breakpoint
CREATE INDEX "sign_in_code_sends_expires_at_idx" ON "sign_in_code_sends" ("expires_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "session_credential_guard"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
	verified boolean;
	credential_id text;
BEGIN
	SELECT email_verified INTO verified FROM "user" WHERE id = NEW.user_id;
	IF verified IS NULL OR verified THEN
		RETURN NEW;
	END IF;
	SELECT id INTO credential_id
	FROM account
	WHERE user_id = NEW.user_id AND provider_id = 'credential'
	ORDER BY id
	FOR SHARE;
	IF credential_id IS NULL THEN
		RAISE EXCEPTION 'no credential account for unverified user' USING ERRCODE = '23514';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "session_credential_guard_trigger" ON "session";
--> statement-breakpoint
CREATE TRIGGER "session_credential_guard_trigger"
BEFORE INSERT ON "session"
FOR EACH ROW EXECUTE FUNCTION "session_credential_guard"();
