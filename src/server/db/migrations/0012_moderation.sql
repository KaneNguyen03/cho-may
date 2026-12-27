ALTER TYPE "public"."audit_action" ADD VALUE 'product_approved';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'product_rejected';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'product_taken_down';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'shop_approved';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'shop_rejected';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'shop_suspended';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'shop_reactivated';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'review_hidden';--> statement-breakpoint
ALTER TYPE "public"."audit_target" ADD VALUE 'product';--> statement-breakpoint
ALTER TYPE "public"."audit_target" ADD VALUE 'shop';--> statement-breakpoint
ALTER TYPE "public"."audit_target" ADD VALUE 'review';--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_rejection_reason_within_its_bound" CHECK (char_length("products"."rejection_reason") <= 200);