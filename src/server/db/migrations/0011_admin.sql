CREATE TYPE "public"."audit_action" AS ENUM('user_suspended', 'user_reactivated');--> statement-breakpoint
CREATE TYPE "public"."audit_target" AS ENUM('user');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" "audit_action" NOT NULL,
	"target_type" "audit_target" NOT NULL,
	"target_id" uuid NOT NULL,
	"detail" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_log_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "audit_log_detail_within_its_bound" CHECK (char_length("audit_log"."detail") <= 200)
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor" FOREIGN KEY ("sandbox_id","actor_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE FUNCTION "audit_row_stays_as_written"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE held uuid[] := ARRAY[OLD."sandbox_id"];
BEGIN
  IF TG_OP = 'UPDATE' THEN held := held || NEW."sandbox_id"; END IF;
  IF EXISTS (SELECT 1 FROM "sandboxes" s WHERE s."id" = ANY(held) AND NOT s."is_template") THEN
    RAISE EXCEPTION 'a line of the audit log is only ever added' USING ERRCODE = 'check_violation', CONSTRAINT = 'audit_log_only_added';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "audit_log_only_added" BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "audit_row_stays_as_written"();--> statement-breakpoint
CREATE OR REPLACE FUNCTION "what_was_ordered_stays"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "sandboxes" s WHERE s."id" IN (OLD."sandbox_id", NEW."sandbox_id") AND NOT s."is_template") THEN RETURN NULL; END IF;
  RAISE EXCEPTION 'what was ordered never changes' USING ERRCODE = 'check_violation', CONSTRAINT = TG_NAME;
END $$;
