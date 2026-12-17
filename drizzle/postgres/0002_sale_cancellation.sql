ALTER TYPE "public"."stock_movement_type" ADD VALUE 'cancelamento';--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "cancelledAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "cancelledBy" integer;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "cancellationReason" text;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_cancelledBy_users_id_fk" FOREIGN KEY ("cancelledBy") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;