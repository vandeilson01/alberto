ALTER TABLE "sales" ADD COLUMN "feeCents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "passwordHash" text;