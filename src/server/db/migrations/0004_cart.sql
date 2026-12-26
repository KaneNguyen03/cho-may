CREATE TABLE "cart_items" (
	"sandbox_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cart_items_sandbox_id_user_id_product_id_pk" PRIMARY KEY("sandbox_id","user_id","product_id"),
	CONSTRAINT "cart_items_quantity_one_to_ten" CHECK ("cart_items"."quantity" between 1 and 10)
);
--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_user" FOREIGN KEY ("sandbox_id","user_id") REFERENCES "public"."users"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product" FOREIGN KEY ("sandbox_id","product_id") REFERENCES "public"."products"("sandbox_id","id") ON DELETE cascade ON UPDATE no action;