CREATE TYPE "public"."person" AS ENUM('mom', 'dad', 'me');--> statement-breakpoint
CREATE TABLE "diary_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text,
	"entry_date" date,
	"body" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pin_id" uuid NOT NULL,
	"blob_path" text NOT NULL,
	"thumb_path" text,
	"alt" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person" "person" NOT NULL,
	"year" integer NOT NULL,
	"month" integer,
	"day" integer,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"place_name" text,
	"title" text,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pins_month_range" CHECK ("pins"."month" is null or ("pins"."month" between 1 and 12)),
	CONSTRAINT "pins_day_range" CHECK ("pins"."day" is null or ("pins"."day" between 1 and 31)),
	CONSTRAINT "pins_day_needs_month" CHECK ("pins"."day" is null or "pins"."month" is not null),
	CONSTRAINT "pins_lat_range" CHECK ("pins"."lat" between -90 and 90),
	CONSTRAINT "pins_lng_range" CHECK ("pins"."lng" between -180 and 180)
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"site_title" text NOT NULL,
	"intro_text" text NOT NULL,
	CONSTRAINT "site_settings_single_row" CHECK ("site_settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_pin_id_pins_id_fk" FOREIGN KEY ("pin_id") REFERENCES "public"."pins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photos_pin_idx" ON "photos" USING btree ("pin_id");--> statement-breakpoint
CREATE INDEX "pins_person_idx" ON "pins" USING btree ("person");