DROP INDEX "pins_person_idx";--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "end_year" integer;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "end_month" integer;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "end_day" integer;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "ongoing" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "pins_person_idx" ON "pins" USING btree ("person","position");--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_end_month_range" CHECK ("pins"."end_month" is null or ("pins"."end_month" between 1 and 12));--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_end_day_range" CHECK ("pins"."end_day" is null or ("pins"."end_day" between 1 and 31));--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_end_day_needs_month" CHECK ("pins"."end_day" is null or "pins"."end_month" is not null);--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_end_month_needs_year" CHECK ("pins"."end_month" is null or "pins"."end_year" is not null);--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_ongoing_no_end" CHECK (not "pins"."ongoing" or "pins"."end_year" is null);--> statement-breakpoint
UPDATE "pins" SET "position" = o.n FROM (
  SELECT "id", row_number() OVER (PARTITION BY "person" ORDER BY "year", "month" NULLS FIRST, "day" NULLS FIRST, "created_at") - 1 AS n FROM "pins"
) o WHERE "pins"."id" = o."id";
