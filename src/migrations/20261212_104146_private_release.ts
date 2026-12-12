import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_sources_kind" AS ENUM('url', 'photo', 'text', 'manual');
  CREATE TYPE "public"."enum_recipes_ingredients_ingredient_source" AS ENUM('auto', 'member');
  CREATE TYPE "public"."enum_capture_drafts_ingredients_ingredient_source" AS ENUM('auto', 'member');
  CREATE TYPE "public"."enum_capture_drafts_kind" AS ENUM('url', 'text', 'photo', 'page');
  CREATE TYPE "public"."enum_ingredients_aliases_language" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_ingredients_category" AS ENUM('vegetable', 'fruit', 'herb', 'spice', 'dairy', 'egg', 'meat', 'fish', 'grain', 'legume', 'nut-seed', 'oil-fat', 'condiment', 'sweetener', 'baking', 'beverage', 'other');
  CREATE TABLE "sources_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  CREATE TABLE "capture_drafts_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer
  );
  
  CREATE TABLE "ingredients_aliases" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"language" "enum_ingredients_aliases_language" NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "ingredients_external_references" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"system" varchar NOT NULL,
  	"identifier" varchar NOT NULL,
  	"url" varchar,
  	"license" varchar,
  	"retrieved_at" timestamp(3) with time zone,
  	"note" varchar
  );
  
  CREATE TABLE "ingredients" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"label_de" varchar NOT NULL,
  	"label_en" varchar NOT NULL,
  	"category" "enum_ingredients_category" NOT NULL,
  	"merged_into_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "sources" ALTER COLUMN "url" DROP NOT NULL;
  ALTER TABLE "sources" ALTER COLUMN "normalized_url" DROP NOT NULL;
  ALTER TABLE "sources" ADD COLUMN "kind" "enum_sources_kind" DEFAULT 'url';
  ALTER TABLE "sources" ADD COLUMN "page" varchar;
  ALTER TABLE "recipes_ingredients" ADD COLUMN "ingredient_id" integer;
  ALTER TABLE "recipes_ingredients" ADD COLUMN "ingredient_source" "enum_recipes_ingredients_ingredient_source";
  ALTER TABLE "capture_drafts_ingredients" ADD COLUMN "ingredient_id" integer;
  ALTER TABLE "capture_drafts_ingredients" ADD COLUMN "ingredient_source" "enum_capture_drafts_ingredients_ingredient_source";
  ALTER TABLE "capture_drafts" ADD COLUMN "kind" "enum_capture_drafts_kind" DEFAULT 'url';
  ALTER TABLE "capture_drafts" ADD COLUMN "page_html" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "pasted_text" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "supplied_image_id" integer;
  ALTER TABLE "capture_drafts" ADD COLUMN "source_page" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "ingredients_id" integer;
  ALTER TABLE "sources_rels" ADD CONSTRAINT "sources_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "sources_rels" ADD CONSTRAINT "sources_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_rels" ADD CONSTRAINT "capture_drafts_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_rels" ADD CONSTRAINT "capture_drafts_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ingredients_aliases" ADD CONSTRAINT "ingredients_aliases_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ingredients_external_references" ADD CONSTRAINT "ingredients_external_references_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_merged_into_id_ingredients_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."ingredients"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "sources_rels_order_idx" ON "sources_rels" USING btree ("order");
  CREATE INDEX "sources_rels_parent_idx" ON "sources_rels" USING btree ("parent_id");
  CREATE INDEX "sources_rels_path_idx" ON "sources_rels" USING btree ("path");
  CREATE INDEX "sources_rels_media_id_idx" ON "sources_rels" USING btree ("media_id");
  CREATE INDEX "capture_drafts_rels_order_idx" ON "capture_drafts_rels" USING btree ("order");
  CREATE INDEX "capture_drafts_rels_parent_idx" ON "capture_drafts_rels" USING btree ("parent_id");
  CREATE INDEX "capture_drafts_rels_path_idx" ON "capture_drafts_rels" USING btree ("path");
  CREATE INDEX "capture_drafts_rels_media_id_idx" ON "capture_drafts_rels" USING btree ("media_id");
  CREATE INDEX "ingredients_aliases_order_idx" ON "ingredients_aliases" USING btree ("_order");
  CREATE INDEX "ingredients_aliases_parent_id_idx" ON "ingredients_aliases" USING btree ("_parent_id");
  CREATE INDEX "ingredients_external_references_order_idx" ON "ingredients_external_references" USING btree ("_order");
  CREATE INDEX "ingredients_external_references_parent_id_idx" ON "ingredients_external_references" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "ingredients_key_idx" ON "ingredients" USING btree ("key");
  CREATE INDEX "ingredients_category_idx" ON "ingredients" USING btree ("category");
  CREATE INDEX "ingredients_merged_into_idx" ON "ingredients" USING btree ("merged_into_id");
  CREATE INDEX "ingredients_updated_at_idx" ON "ingredients" USING btree ("updated_at");
  CREATE INDEX "ingredients_created_at_idx" ON "ingredients" USING btree ("created_at");
  ALTER TABLE "recipes_ingredients" ADD CONSTRAINT "recipes_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "capture_drafts_ingredients" ADD CONSTRAINT "capture_drafts_ingredients_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "capture_drafts" ADD CONSTRAINT "capture_drafts_supplied_image_id_media_id_fk" FOREIGN KEY ("supplied_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_ingredients_fk" FOREIGN KEY ("ingredients_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "recipes_ingredients_ingredient_idx" ON "recipes_ingredients" USING btree ("ingredient_id");
  CREATE INDEX "capture_drafts_ingredients_ingredient_idx" ON "capture_drafts_ingredients" USING btree ("ingredient_id");
  CREATE INDEX "capture_drafts_supplied_image_idx" ON "capture_drafts" USING btree ("supplied_image_id");
  CREATE INDEX "payload_locked_documents_rels_ingredients_id_idx" ON "payload_locked_documents_rels" USING btree ("ingredients_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sources_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ingredients_aliases" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ingredients_external_references" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ingredients" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "sources_rels" CASCADE;
  DROP TABLE "capture_drafts_rels" CASCADE;
  DROP TABLE "ingredients_aliases" CASCADE;
  DROP TABLE "ingredients_external_references" CASCADE;
  DROP TABLE "ingredients" CASCADE;
  ALTER TABLE "recipes_ingredients" DROP CONSTRAINT "recipes_ingredients_ingredient_id_ingredients_id_fk";
  
  ALTER TABLE "capture_drafts_ingredients" DROP CONSTRAINT "capture_drafts_ingredients_ingredient_id_ingredients_id_fk";
  
  ALTER TABLE "capture_drafts" DROP CONSTRAINT "capture_drafts_supplied_image_id_media_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_ingredients_fk";
  
  DROP INDEX "recipes_ingredients_ingredient_idx";
  DROP INDEX "capture_drafts_ingredients_ingredient_idx";
  DROP INDEX "capture_drafts_supplied_image_idx";
  DROP INDEX "payload_locked_documents_rels_ingredients_id_idx";
  ALTER TABLE "sources" ALTER COLUMN "url" SET NOT NULL;
  ALTER TABLE "sources" ALTER COLUMN "normalized_url" SET NOT NULL;
  ALTER TABLE "sources" DROP COLUMN "kind";
  ALTER TABLE "sources" DROP COLUMN "page";
  ALTER TABLE "recipes_ingredients" DROP COLUMN "ingredient_id";
  ALTER TABLE "recipes_ingredients" DROP COLUMN "ingredient_source";
  ALTER TABLE "capture_drafts_ingredients" DROP COLUMN "ingredient_id";
  ALTER TABLE "capture_drafts_ingredients" DROP COLUMN "ingredient_source";
  ALTER TABLE "capture_drafts" DROP COLUMN "kind";
  ALTER TABLE "capture_drafts" DROP COLUMN "page_html";
  ALTER TABLE "capture_drafts" DROP COLUMN "pasted_text";
  ALTER TABLE "capture_drafts" DROP COLUMN "supplied_image_id";
  ALTER TABLE "capture_drafts" DROP COLUMN "source_page";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "ingredients_id";
  DROP TYPE "public"."enum_sources_kind";
  DROP TYPE "public"."enum_recipes_ingredients_ingredient_source";
  DROP TYPE "public"."enum_capture_drafts_ingredients_ingredient_source";
  DROP TYPE "public"."enum_capture_drafts_kind";
  DROP TYPE "public"."enum_ingredients_aliases_language";
  DROP TYPE "public"."enum_ingredients_category";`)
}
