import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_recipes_estimated_fields" AS ENUM('servings', 'prepTimeMinutes', 'cookTimeMinutes', 'totalTimeMinutes', 'difficulty', 'occasion', 'course', 'cuisine', 'diets');
  CREATE TYPE "public"."enum_recipes_occasion" AS ENUM('weekday', 'weekend', 'dinnerParty');
  CREATE TYPE "public"."enum_capture_drafts_estimated_fields" AS ENUM('servings', 'prepTimeMinutes', 'cookTimeMinutes', 'totalTimeMinutes', 'difficulty', 'occasion', 'course', 'cuisine', 'diets');
  CREATE TYPE "public"."enum_capture_drafts_occasion" AS ENUM('weekday', 'weekend', 'dinnerParty');
  CREATE TABLE "recipes_estimated_fields" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_recipes_estimated_fields",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "capture_drafts_estimated_fields" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_capture_drafts_estimated_fields",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  ALTER TABLE "recipes" ADD COLUMN "occasion" "enum_recipes_occasion";
  ALTER TABLE "recipes" ADD COLUMN "estimates_checked_at" timestamp(3) with time zone;
  ALTER TABLE "capture_drafts" ADD COLUMN "occasion" "enum_capture_drafts_occasion";
  ALTER TABLE "recipes_estimated_fields" ADD CONSTRAINT "recipes_estimated_fields_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_estimated_fields" ADD CONSTRAINT "capture_drafts_estimated_fields_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "recipes_estimated_fields_order_idx" ON "recipes_estimated_fields" USING btree ("order");
  CREATE INDEX "recipes_estimated_fields_parent_idx" ON "recipes_estimated_fields" USING btree ("parent_id");
  CREATE INDEX "capture_drafts_estimated_fields_order_idx" ON "capture_drafts_estimated_fields" USING btree ("order");
  CREATE INDEX "capture_drafts_estimated_fields_parent_idx" ON "capture_drafts_estimated_fields" USING btree ("parent_id");
  CREATE INDEX "recipes_occasion_idx" ON "recipes" USING btree ("occasion");
  CREATE INDEX "capture_drafts_occasion_idx" ON "capture_drafts" USING btree ("occasion");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "recipes_estimated_fields" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_estimated_fields" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "recipes_estimated_fields" CASCADE;
  DROP TABLE "capture_drafts_estimated_fields" CASCADE;
  DROP INDEX "recipes_occasion_idx";
  DROP INDEX "capture_drafts_occasion_idx";
  ALTER TABLE "recipes" DROP COLUMN "occasion";
  ALTER TABLE "recipes" DROP COLUMN "estimates_checked_at";
  ALTER TABLE "capture_drafts" DROP COLUMN "occasion";
  DROP TYPE "public"."enum_recipes_estimated_fields";
  DROP TYPE "public"."enum_recipes_occasion";
  DROP TYPE "public"."enum_capture_drafts_estimated_fields";
  DROP TYPE "public"."enum_capture_drafts_occasion";`)
}
