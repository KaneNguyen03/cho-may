CREATE TYPE "public"."voucher_kind" AS ENUM('percent', 'fixed');--> statement-breakpoint
CREATE TABLE "voucher_redemptions" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"voucher_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"checkout_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voucher_redemptions_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "voucher_redemptions_once_per_buyer" UNIQUE("sandbox_id","voucher_id","user_id"),
	CONSTRAINT "voucher_redemptions_one_for_a_checkout" UNIQUE("sandbox_id","checkout_id")
);
--> statement-breakpoint
CREATE TABLE "vouchers" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"kind" "voucher_kind" NOT NULL,
	"value" integer NOT NULL,
	"max_discount_vnd" integer,
	"min_spend_vnd" integer DEFAULT 0 NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"usage_limit" integer NOT NULL,
	"used_count" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "vouchers_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "vouchers_code_per_sandbox" UNIQUE("sandbox_id","code"),
	CONSTRAINT "vouchers_used_within_the_limit" CHECK ("vouchers"."used_count" between 0 and "vouchers"."usage_limit"),
	CONSTRAINT "vouchers_value_fits_its_kind" CHECK ("vouchers"."value" >= 1 and ("vouchers"."kind" <> 'percent' or "vouchers"."value" <= 100)),
	CONSTRAINT "vouchers_amounts_in_range" CHECK ("vouchers"."min_spend_vnd" >= 0 and "vouchers"."max_discount_vnd" >= 1),
	CONSTRAINT "vouchers_starts_before_it_ends" CHECK ("vouchers"."starts_at" < "vouchers"."ends_at")
);
--> statement-breakpoint
ALTER TABLE "checkouts" ADD COLUMN "voucher_id" uuid;--> statement-breakpoint
ALTER TABLE "voucher_redemptions" ADD CONSTRAINT "voucher_redemptions_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voucher_redemptions" ADD CONSTRAINT "voucher_redemptions_voucher" FOREIGN KEY ("sandbox_id","voucher_id") REFERENCES "public"."vouchers"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voucher_redemptions" ADD CONSTRAINT "voucher_redemptions_user" FOREIGN KEY ("sandbox_id","user_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voucher_redemptions" ADD CONSTRAINT "voucher_redemptions_checkout" FOREIGN KEY ("sandbox_id","checkout_id") REFERENCES "public"."checkouts"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkouts" ADD CONSTRAINT "checkouts_voucher" FOREIGN KEY ("sandbox_id","voucher_id") REFERENCES "public"."vouchers"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_entries_one_refund_for_an_order" ON "wallet_entries" USING btree ("sandbox_id","order_id") WHERE "wallet_entries"."reason" = 'refund';--> statement-breakpoint
INSERT INTO "wallet_entries" ("sandbox_id", "user_id", "amount_vnd", "reason")
SELECT u."sandbox_id", u."id", u."wallet_vnd" - coalesce(e.held, 0), 'seed'
FROM "users" u
LEFT JOIN (SELECT "sandbox_id", "user_id", sum("amount_vnd") AS held FROM "wallet_entries" GROUP BY 1, 2) e
  ON e."sandbox_id" = u."sandbox_id" AND e."user_id" = u."id"
WHERE u."wallet_vnd" > coalesce(e.held, 0);--> statement-breakpoint
CREATE FUNCTION "wallet_entry_stays_as_written"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "sandboxes" s WHERE s."id" = OLD."sandbox_id" AND NOT s."is_template") THEN
    RAISE EXCEPTION 'a wallet entry is only ever added' USING ERRCODE = 'check_violation', CONSTRAINT = 'wallet_entries_only_added';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "wallet_entries_only_added" BEFORE UPDATE OR DELETE ON "wallet_entries"
  FOR EACH ROW EXECUTE FUNCTION "wallet_entry_stays_as_written"();--> statement-breakpoint
CREATE FUNCTION "wallet_is_the_sum_of_its_entries"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE holder uuid;
BEGIN
  IF TG_TABLE_NAME = 'users' THEN holder := NEW."id"; ELSE holder := NEW."user_id"; END IF;
  IF EXISTS (
    SELECT 1 FROM "users" u WHERE u."sandbox_id" = NEW."sandbox_id" AND u."id" = holder
      AND u."wallet_vnd" IS DISTINCT FROM
        (SELECT coalesce(sum(e."amount_vnd"), 0) FROM "wallet_entries" e WHERE e."sandbox_id" = u."sandbox_id" AND e."user_id" = u."id")
  ) THEN
    RAISE EXCEPTION 'a wallet holds the sum of its entries' USING ERRCODE = 'check_violation', CONSTRAINT = 'users_wallet_is_its_entries';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "users_wallet_is_its_entries" AFTER INSERT OR UPDATE OF "wallet_vnd" ON "users"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "wallet_is_the_sum_of_its_entries"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "wallet_entries_add_up_to_the_wallet" AFTER INSERT ON "wallet_entries"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "wallet_is_the_sum_of_its_entries"();--> statement-breakpoint
CREATE FUNCTION "order_adds_up"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "orders" o WHERE o."sandbox_id" = NEW."sandbox_id" AND o."id" = NEW."id"
      AND o."subtotal_vnd" IS DISTINCT FROM
        (SELECT sum(i."line_total_vnd") FROM "order_items" i WHERE i."sandbox_id" = o."sandbox_id" AND i."order_id" = o."id")
  ) THEN
    RAISE EXCEPTION 'an order is the sum of its lines' USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_subtotal_is_its_lines';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "checkouts" c, LATERAL (
      SELECT sum(o."subtotal_vnd") AS subtotal, sum(o."discount_vnd") AS discount, sum(o."shipping_vnd") AS shipping, sum(o."total_vnd") AS total
      FROM "orders" o WHERE o."sandbox_id" = c."sandbox_id" AND o."checkout_id" = c."id") sums
    WHERE c."sandbox_id" = NEW."sandbox_id" AND c."id" = NEW."checkout_id"
      AND (c."subtotal_vnd", c."discount_vnd", c."shipping_vnd", c."total_vnd") IS DISTINCT FROM (sums.subtotal, sums.discount, sums.shipping, sums.total)
  ) THEN
    RAISE EXCEPTION 'a checkout is the sum of its orders' USING ERRCODE = 'check_violation', CONSTRAINT = 'checkouts_sums_are_its_orders';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "orders_add_up" AFTER INSERT ON "orders"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "order_adds_up"();--> statement-breakpoint
CREATE FUNCTION "what_was_ordered_stays"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'what was ordered never changes' USING ERRCODE = 'check_violation', CONSTRAINT = TG_NAME;
END $$;--> statement-breakpoint
CREATE TRIGGER "checkouts_stay_as_placed" AFTER UPDATE ON "checkouts" FOR EACH ROW
  WHEN ((OLD."buyer_id", OLD."payment_method", OLD."voucher_id", OLD."subtotal_vnd", OLD."discount_vnd", OLD."shipping_vnd", OLD."total_vnd")
    IS DISTINCT FROM (NEW."buyer_id", NEW."payment_method", NEW."voucher_id", NEW."subtotal_vnd", NEW."discount_vnd", NEW."shipping_vnd", NEW."total_vnd"))
  EXECUTE FUNCTION "what_was_ordered_stays"();--> statement-breakpoint
CREATE TRIGGER "orders_stay_as_placed" AFTER UPDATE ON "orders" FOR EACH ROW
  WHEN ((OLD."checkout_id", OLD."shop_id", OLD."subtotal_vnd", OLD."discount_vnd", OLD."shipping_vnd", OLD."total_vnd")
    IS DISTINCT FROM (NEW."checkout_id", NEW."shop_id", NEW."subtotal_vnd", NEW."discount_vnd", NEW."shipping_vnd", NEW."total_vnd"))
  EXECUTE FUNCTION "what_was_ordered_stays"();--> statement-breakpoint
CREATE TRIGGER "order_items_stay_as_placed" AFTER UPDATE ON "order_items" FOR EACH ROW
  WHEN ((OLD."order_id", OLD."product_id", OLD."unit_price_vnd", OLD."quantity", OLD."line_total_vnd")
    IS DISTINCT FROM (NEW."order_id", NEW."product_id", NEW."unit_price_vnd", NEW."quantity", NEW."line_total_vnd"))
  EXECUTE FUNCTION "what_was_ordered_stays"();
