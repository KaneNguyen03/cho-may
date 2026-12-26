CREATE TABLE "upload_removals" (
	"pathname" text PRIMARY KEY NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "uploads" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"place" integer NOT NULL,
	"pathname" text NOT NULL,
	"bytes" integer,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uploads_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "uploads_place" UNIQUE("sandbox_id","place"),
	CONSTRAINT "uploads_at_most_six" CHECK ("uploads"."place" between 1 and 6),
	CONSTRAINT "uploads_measured_when_stored" CHECK (num_nulls("uploads"."bytes", "uploads"."width", "uploads"."height") in (0, 3))
);
--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_owner" FOREIGN KEY ("sandbox_id","owner_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE FUNCTION "file_of_a_removed_upload_is_queued"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "upload_removals" ("pathname") VALUES (OLD."pathname") ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "uploads_queue_their_file" AFTER DELETE ON "uploads"
  FOR EACH ROW EXECUTE FUNCTION "file_of_a_removed_upload_is_queued"();
