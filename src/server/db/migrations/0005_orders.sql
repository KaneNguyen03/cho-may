CREATE TYPE "public"."order_status" AS ENUM('pending', 'confirmed', 'shipping', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cod', 'wallet');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('unpaid', 'paid', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."wallet_reason" AS ENUM('seed', 'payment', 'refund');--> statement-breakpoint
CREATE TABLE "addresses" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"recipient" text NOT NULL,
	"phone" text NOT NULL,
	"line" text NOT NULL,
	"province" text NOT NULL,
	CONSTRAINT "addresses_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "addresses_one_per_user" UNIQUE("sandbox_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "checkouts" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"buyer_id" uuid NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"payment_method" "payment_method" NOT NULL,
	"subtotal_vnd" integer NOT NULL,
	"discount_vnd" integer NOT NULL,
	"shipping_vnd" integer NOT NULL,
	"total_vnd" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkouts_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "checkouts_key_per_buyer" UNIQUE("sandbox_id","buyer_id","idempotency_key"),
	CONSTRAINT "checkouts_total_adds_up" CHECK ("checkouts"."total_vnd" = "checkouts"."subtotal_vnd" - "checkouts"."discount_vnd" + "checkouts"."shipping_vnd"),
	CONSTRAINT "checkouts_parts_in_range" CHECK ("checkouts"."subtotal_vnd" > 0 and "checkouts"."discount_vnd" between 0 and "checkouts"."subtotal_vnd" and "checkouts"."shipping_vnd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "order_events" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"from_status" "order_status",
	"to_status" "order_status" NOT NULL,
	"actor_id" uuid NOT NULL,
	"actor_role" "user_role" NOT NULL,
	"note" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_events_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id")
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"title" text NOT NULL,
	"title_en" text,
	"unit_price_vnd" integer NOT NULL,
	"quantity" integer NOT NULL,
	"line_total_vnd" integer NOT NULL,
	CONSTRAINT "order_items_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "order_items_one_line_per_product" UNIQUE("sandbox_id","order_id","product_id"),
	CONSTRAINT "order_items_line_total" CHECK ("order_items"."line_total_vnd" = "order_items"."unit_price_vnd" * "order_items"."quantity"),
	CONSTRAINT "order_items_price_and_quantity_positive" CHECK ("order_items"."unit_price_vnd" > 0 and "order_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"checkout_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"status" "order_status" DEFAULT 'pending' NOT NULL,
	"payment_status" "payment_status" NOT NULL,
	"subtotal_vnd" integer NOT NULL,
	"discount_vnd" integer NOT NULL,
	"shipping_vnd" integer NOT NULL,
	"total_vnd" integer NOT NULL,
	"recipient" text NOT NULL,
	"phone" text NOT NULL,
	"address_line" text NOT NULL,
	"province" text NOT NULL,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "orders_one_per_shop_in_a_checkout" UNIQUE("sandbox_id","checkout_id","shop_id"),
	CONSTRAINT "orders_total_adds_up" CHECK ("orders"."total_vnd" = "orders"."subtotal_vnd" - "orders"."discount_vnd" + "orders"."shipping_vnd"),
	CONSTRAINT "orders_parts_in_range" CHECK ("orders"."subtotal_vnd" > 0 and "orders"."discount_vnd" between 0 and "orders"."subtotal_vnd" and "orders"."shipping_vnd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "wallet_entries" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"amount_vnd" integer NOT NULL,
	"reason" "wallet_reason" NOT NULL,
	"checkout_id" uuid,
	"order_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_entries_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "wallet_entries_reason_matches_what_it_moves" CHECK (case "wallet_entries"."reason"
        when 'seed' then "wallet_entries"."amount_vnd" > 0 and "wallet_entries"."checkout_id" is null and "wallet_entries"."order_id" is null
        when 'payment' then "wallet_entries"."amount_vnd" < 0 and "wallet_entries"."checkout_id" is not null and "wallet_entries"."order_id" is null
        else "wallet_entries"."amount_vnd" > 0 and "wallet_entries"."order_id" is not null
      end)
);
--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user" FOREIGN KEY ("sandbox_id","user_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkouts" ADD CONSTRAINT "checkouts_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkouts" ADD CONSTRAINT "checkouts_buyer" FOREIGN KEY ("sandbox_id","buyer_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order" FOREIGN KEY ("sandbox_id","order_id") REFERENCES "public"."orders"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_actor" FOREIGN KEY ("sandbox_id","actor_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order" FOREIGN KEY ("sandbox_id","order_id") REFERENCES "public"."orders"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product" FOREIGN KEY ("sandbox_id","product_id") REFERENCES "public"."products"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_checkout" FOREIGN KEY ("sandbox_id","checkout_id") REFERENCES "public"."checkouts"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_shop" FOREIGN KEY ("sandbox_id","shop_id") REFERENCES "public"."shops"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_user" FOREIGN KEY ("sandbox_id","user_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_checkout" FOREIGN KEY ("sandbox_id","checkout_id") REFERENCES "public"."checkouts"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_order" FOREIGN KEY ("sandbox_id","order_id") REFERENCES "public"."orders"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_entries_one_payment_for_a_checkout" ON "wallet_entries" USING btree ("sandbox_id","checkout_id") WHERE "wallet_entries"."reason" = 'payment';