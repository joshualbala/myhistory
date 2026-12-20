DROP INDEX "pins_person_idx";--> statement-breakpoint
ALTER TABLE "pins" ALTER COLUMN "person_id" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "pins_person_idx" ON "pins" USING btree ("person_id","position");--> statement-breakpoint
ALTER TABLE "pins" DROP COLUMN "person";--> statement-breakpoint
DROP TYPE "public"."person";