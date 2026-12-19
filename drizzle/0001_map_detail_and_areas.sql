CREATE TYPE "public"."pin_area_kind" AS ENUM('none', 'circle', 'shape');--> statement-breakpoint
CREATE TYPE "public"."pin_detail" AS ENUM('country', 'city', 'neighborhood', 'address');--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "detail" "pin_detail" DEFAULT 'city' NOT NULL;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "area_kind" "pin_area_kind" DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "area_radius_m" integer;--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "area_geojson" jsonb;--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_area_radius_range" CHECK ("pins"."area_radius_m" is null or ("pins"."area_radius_m" between 50 and 1000000));