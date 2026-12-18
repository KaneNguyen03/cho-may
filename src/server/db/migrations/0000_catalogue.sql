CREATE TYPE "public"."image_kind" AS ENUM('library', 'upload');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('draft', 'pending', 'active', 'rejected', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."shop_status" AS ENUM('pending', 'active', 'rejected', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('buyer', 'seller', 'admin');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'suspended');--> statement-breakpoint
CREATE TABLE "categories" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name_vi" text NOT NULL,
	"name_en" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "categories_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "categories_slug_per_sandbox" UNIQUE("sandbox_id","slug")
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" "image_kind" NOT NULL,
	"path" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"alt" text NOT NULL,
	CONSTRAINT "product_images_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "product_images_position" UNIQUE("sandbox_id","product_id","position"),
	CONSTRAINT "product_images_at_most_four" CHECK ("product_images"."position" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"title_en" text,
	"description_en" text,
	"price_vnd" integer NOT NULL,
	"deal_price_vnd" integer,
	"stock" integer NOT NULL,
	"status" "product_status" DEFAULT 'draft' NOT NULL,
	"rejection_reason" text,
	"rating_sum" integer DEFAULT 0 NOT NULL,
	"rating_count" integer DEFAULT 0 NOT NULL,
	"sold_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "products_slug_per_sandbox" UNIQUE("sandbox_id","slug"),
	CONSTRAINT "products_price_positive" CHECK ("products"."price_vnd" > 0),
	CONSTRAINT "products_deal_below_price" CHECK ("products"."deal_price_vnd" > 0 and "products"."deal_price_vnd" < "products"."price_vnd"),
	CONSTRAINT "products_stock_not_negative" CHECK ("products"."stock" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sandboxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"is_template" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"ip_hash" text,
	CONSTRAINT "sandboxes_only_the_template_never_expires" CHECK ("sandboxes"."is_template" = ("sandboxes"."expires_at" is null))
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text NOT NULL,
	"province" text NOT NULL,
	"status" "shop_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shops_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "shops_one_per_owner" UNIQUE("sandbox_id","owner_id"),
	CONSTRAINT "shops_slug_per_sandbox" UNIQUE("sandbox_id","slug")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"sandbox_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"display_name" text NOT NULL,
	"role" "user_role" NOT NULL,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"wallet_vnd" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id"),
	CONSTRAINT "users_wallet_not_negative" CHECK ("users"."wallet_vnd" >= 0)
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product" FOREIGN KEY ("sandbox_id","product_id") REFERENCES "public"."products"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_shop" FOREIGN KEY ("sandbox_id","shop_id") REFERENCES "public"."shops"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category" FOREIGN KEY ("sandbox_id","category_id") REFERENCES "public"."categories"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_owner" FOREIGN KEY ("sandbox_id","owner_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sandboxes_one_template" ON "sandboxes" USING btree ("is_template") WHERE "sandboxes"."is_template";--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_per_sandbox" ON "users" USING btree ("sandbox_id",lower("email"));