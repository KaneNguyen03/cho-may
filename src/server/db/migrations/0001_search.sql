CREATE EXTENSION IF NOT EXISTS "pg_trgm";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "title_folded" text;--> statement-breakpoint
UPDATE "products" SET "title_folded" = '';--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "title_folded" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "description_en" text;
