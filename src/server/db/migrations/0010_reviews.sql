CREATE TYPE "public"."review_status" AS ENUM('visible', 'hidden');--> statement-breakpoint
CREATE TABLE "reviews" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"order_item_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"status" "review_status" DEFAULT 'visible' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "reviews_one_for_an_order_item" UNIQUE("sandbox_id","order_item_id"),
	CONSTRAINT "reviews_rating_one_to_five" CHECK ("reviews"."rating" between 1 and 5),
	CONSTRAINT "reviews_body_within_its_bound" CHECK (char_length("reviews"."body") <= 500)
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_item" FOREIGN KEY ("sandbox_id","order_item_id") REFERENCES "public"."order_items"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_product" FOREIGN KEY ("sandbox_id","product_id") REFERENCES "public"."products"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_author" FOREIGN KEY ("sandbox_id","author_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_cancel_reason_within_its_bound" CHECK (char_length("orders"."cancel_reason") <= 200);--> statement-breakpoint
UPDATE "products" SET "rating_sum" = 0, "rating_count" = 0, "sold_count" = 0
WHERE "rating_sum" <> 0 OR "rating_count" <> 0 OR "sold_count" <> 0;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "what_was_ordered_stays"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "sandboxes" s WHERE s."id" = NEW."sandbox_id" AND s."is_template") THEN RETURN NULL; END IF;
  RAISE EXCEPTION 'what was ordered never changes' USING ERRCODE = 'check_violation', CONSTRAINT = TG_NAME;
END $$;
