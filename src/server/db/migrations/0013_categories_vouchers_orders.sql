ALTER TYPE "public"."audit_action" ADD VALUE 'category_created';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'category_renamed';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'category_moved';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'category_deleted';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'voucher_created';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'voucher_disabled';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'order_cancelled';--> statement-breakpoint
ALTER TYPE "public"."audit_target" ADD VALUE 'category';--> statement-breakpoint
ALTER TYPE "public"."audit_target" ADD VALUE 'voucher';--> statement-breakpoint
ALTER TYPE "public"."audit_target" ADD VALUE 'order';