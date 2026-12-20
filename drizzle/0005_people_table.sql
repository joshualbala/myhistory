CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pins" ADD COLUMN "person_id" uuid;--> statement-breakpoint
ALTER TABLE "pins" ADD CONSTRAINT "pins_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "people" ("name", "color", "position") VALUES ('Mom', 'red', 0), ('Dad', 'orange', 1), ('Me', 'blue', 2);
--> statement-breakpoint
UPDATE "pins" SET "person_id" = "people"."id" FROM "people"
WHERE "people"."name" = CASE "pins"."person" WHEN 'mom' THEN 'Mom' WHEN 'dad' THEN 'Dad' ELSE 'Me' END;
