import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_recipes_diets" AS ENUM('vegetarian', 'vegan', 'glutenFree', 'dairyFree', 'lowCarb');
  CREATE TYPE "public"."enum_recipes_difficulty" AS ENUM('easy', 'medium', 'hard');
  CREATE TYPE "public"."enum_capture_drafts_diets" AS ENUM('vegetarian', 'vegan', 'glutenFree', 'dairyFree', 'lowCarb');
  CREATE TYPE "public"."enum_capture_drafts_status" AS ENUM('processing', 'ready', 'failed');
  CREATE TYPE "public"."enum_capture_drafts_difficulty" AS ENUM('easy', 'medium', 'hard');
  CREATE TABLE "source_snapshots" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"source_id" integer NOT NULL,
  	"title" varchar,
  	"extraction_method" varchar,
  	"content" jsonb NOT NULL,
  	"captured_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "recipes_ingredients" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"original" varchar NOT NULL,
  	"quantity" numeric,
  	"quantity_max" numeric,
  	"unit" varchar,
  	"name" varchar,
  	"qualifiers" varchar
  );
  
  CREATE TABLE "recipes_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "recipes_diets" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_recipes_diets",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "recipes_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "capture_drafts_ingredients" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"original" varchar NOT NULL,
  	"quantity" numeric,
  	"quantity_max" numeric,
  	"unit" varchar,
  	"name" varchar,
  	"qualifiers" varchar
  );
  
  CREATE TABLE "capture_drafts_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "capture_drafts_diets" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_capture_drafts_diets",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "capture_drafts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"recipe_id" integer,
  	"created_by_id" integer NOT NULL,
  	"status" "enum_capture_drafts_status" DEFAULT 'processing' NOT NULL,
  	"source_url" varchar,
  	"normalized_url" varchar,
  	"identity_key" varchar,
  	"attempt" numeric DEFAULT 1 NOT NULL,
  	"extraction_method" varchar,
  	"error_message" varchar,
  	"extracted" jsonb,
  	"title" varchar,
  	"description" varchar,
  	"image_id" integer,
  	"image_url" varchar,
  	"servings" numeric,
  	"yield_text" varchar,
  	"prep_time_minutes" numeric,
  	"cook_time_minutes" numeric,
  	"total_time_minutes" numeric,
  	"course" varchar,
  	"cuisine" varchar,
  	"difficulty" "enum_capture_drafts_difficulty",
  	"notes" varchar,
  	"publisher" varchar,
  	"creator_name" varchar,
  	"instructions_handoff" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "capture_drafts_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  ALTER TABLE "payload_jobs_log" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload_jobs" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "payload_jobs_log" CASCADE;
  DROP TABLE "payload_jobs" CASCADE;
  ALTER TABLE "media" ALTER COLUMN "alt" DROP NOT NULL;
  ALTER TABLE "media" ADD COLUMN "source_url" varchar;
  ALTER TABLE "media" ADD COLUMN "sizes_card_url" varchar;
  ALTER TABLE "media" ADD COLUMN "sizes_card_width" numeric;
  ALTER TABLE "media" ADD COLUMN "sizes_card_height" numeric;
  ALTER TABLE "media" ADD COLUMN "sizes_card_mime_type" varchar;
  ALTER TABLE "media" ADD COLUMN "sizes_card_filesize" numeric;
  ALTER TABLE "media" ADD COLUMN "sizes_card_filename" varchar;
  ALTER TABLE "media" ADD COLUMN "sizes_hero_url" varchar;
  ALTER TABLE "media" ADD COLUMN "sizes_hero_width" numeric;
  ALTER TABLE "media" ADD COLUMN "sizes_hero_height" numeric;
  ALTER TABLE "media" ADD COLUMN "sizes_hero_mime_type" varchar;
  ALTER TABLE "media" ADD COLUMN "sizes_hero_filesize" numeric;
  ALTER TABLE "media" ADD COLUMN "sizes_hero_filename" varchar;
  ALTER TABLE "recipes" ADD COLUMN "link_only" boolean DEFAULT true;
  ALTER TABLE "recipes" ADD COLUMN "description" varchar;
  ALTER TABLE "recipes" ADD COLUMN "image_id" integer;
  ALTER TABLE "recipes" ADD COLUMN "image_url" varchar;
  ALTER TABLE "recipes" ADD COLUMN "servings" numeric;
  ALTER TABLE "recipes" ADD COLUMN "yield_text" varchar;
  ALTER TABLE "recipes" ADD COLUMN "prep_time_minutes" numeric;
  ALTER TABLE "recipes" ADD COLUMN "cook_time_minutes" numeric;
  ALTER TABLE "recipes" ADD COLUMN "total_time_minutes" numeric;
  ALTER TABLE "recipes" ADD COLUMN "course" varchar;
  ALTER TABLE "recipes" ADD COLUMN "cuisine" varchar;
  ALTER TABLE "recipes" ADD COLUMN "difficulty" "enum_recipes_difficulty";
  ALTER TABLE "recipes" ADD COLUMN "notes" varchar;
  ALTER TABLE "recipes" ADD COLUMN "publisher" varchar;
  ALTER TABLE "recipes" ADD COLUMN "creator_name" varchar;
  ALTER TABLE "recipes" ADD COLUMN "instructions_handoff" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "source_snapshots_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "capture_drafts_id" integer;
  ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "source_snapshots" ADD CONSTRAINT "source_snapshots_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "recipes_ingredients" ADD CONSTRAINT "recipes_ingredients_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipes_steps" ADD CONSTRAINT "recipes_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipes_diets" ADD CONSTRAINT "recipes_diets_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipes_texts" ADD CONSTRAINT "recipes_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_ingredients" ADD CONSTRAINT "capture_drafts_ingredients_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_steps" ADD CONSTRAINT "capture_drafts_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_diets" ADD CONSTRAINT "capture_drafts_diets_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts" ADD CONSTRAINT "capture_drafts_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "capture_drafts" ADD CONSTRAINT "capture_drafts_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "capture_drafts" ADD CONSTRAINT "capture_drafts_created_by_id_household_memberships_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."household_memberships"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "capture_drafts" ADD CONSTRAINT "capture_drafts_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "capture_drafts_texts" ADD CONSTRAINT "capture_drafts_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "source_snapshots_household_idx" ON "source_snapshots" USING btree ("household_id");
  CREATE UNIQUE INDEX "source_snapshots_source_idx" ON "source_snapshots" USING btree ("source_id");
  CREATE INDEX "source_snapshots_updated_at_idx" ON "source_snapshots" USING btree ("updated_at");
  CREATE INDEX "source_snapshots_created_at_idx" ON "source_snapshots" USING btree ("created_at");
  CREATE INDEX "recipes_ingredients_order_idx" ON "recipes_ingredients" USING btree ("_order");
  CREATE INDEX "recipes_ingredients_parent_id_idx" ON "recipes_ingredients" USING btree ("_parent_id");
  CREATE INDEX "recipes_steps_order_idx" ON "recipes_steps" USING btree ("_order");
  CREATE INDEX "recipes_steps_parent_id_idx" ON "recipes_steps" USING btree ("_parent_id");
  CREATE INDEX "recipes_diets_order_idx" ON "recipes_diets" USING btree ("order");
  CREATE INDEX "recipes_diets_parent_idx" ON "recipes_diets" USING btree ("parent_id");
  CREATE INDEX "recipes_texts_order_parent" ON "recipes_texts" USING btree ("order","parent_id");
  CREATE INDEX "capture_drafts_ingredients_order_idx" ON "capture_drafts_ingredients" USING btree ("_order");
  CREATE INDEX "capture_drafts_ingredients_parent_id_idx" ON "capture_drafts_ingredients" USING btree ("_parent_id");
  CREATE INDEX "capture_drafts_steps_order_idx" ON "capture_drafts_steps" USING btree ("_order");
  CREATE INDEX "capture_drafts_steps_parent_id_idx" ON "capture_drafts_steps" USING btree ("_parent_id");
  CREATE INDEX "capture_drafts_diets_order_idx" ON "capture_drafts_diets" USING btree ("order");
  CREATE INDEX "capture_drafts_diets_parent_idx" ON "capture_drafts_diets" USING btree ("parent_id");
  CREATE INDEX "capture_drafts_household_idx" ON "capture_drafts" USING btree ("household_id");
  CREATE INDEX "capture_drafts_recipe_idx" ON "capture_drafts" USING btree ("recipe_id");
  CREATE INDEX "capture_drafts_created_by_idx" ON "capture_drafts" USING btree ("created_by_id");
  CREATE INDEX "capture_drafts_status_idx" ON "capture_drafts" USING btree ("status");
  CREATE INDEX "capture_drafts_normalized_url_idx" ON "capture_drafts" USING btree ("normalized_url");
  CREATE UNIQUE INDEX "capture_drafts_identity_key_idx" ON "capture_drafts" USING btree ("identity_key");
  CREATE INDEX "capture_drafts_image_idx" ON "capture_drafts" USING btree ("image_id");
  CREATE INDEX "capture_drafts_prep_time_minutes_idx" ON "capture_drafts" USING btree ("prep_time_minutes");
  CREATE INDEX "capture_drafts_total_time_minutes_idx" ON "capture_drafts" USING btree ("total_time_minutes");
  CREATE INDEX "capture_drafts_course_idx" ON "capture_drafts" USING btree ("course");
  CREATE INDEX "capture_drafts_cuisine_idx" ON "capture_drafts" USING btree ("cuisine");
  CREATE INDEX "capture_drafts_updated_at_idx" ON "capture_drafts" USING btree ("updated_at");
  CREATE INDEX "capture_drafts_created_at_idx" ON "capture_drafts" USING btree ("created_at");
  CREATE INDEX "capture_drafts_texts_order_parent" ON "capture_drafts_texts" USING btree ("order","parent_id");
  ALTER TABLE "recipes" ADD CONSTRAINT "recipes_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_source_snapshots_fk" FOREIGN KEY ("source_snapshots_id") REFERENCES "public"."source_snapshots"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_capture_drafts_fk" FOREIGN KEY ("capture_drafts_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "media_source_url_idx" ON "media" USING btree ("source_url");
  CREATE INDEX "media_sizes_card_sizes_card_filename_idx" ON "media" USING btree ("sizes_card_filename");
  CREATE INDEX "media_sizes_hero_sizes_hero_filename_idx" ON "media" USING btree ("sizes_hero_filename");
  CREATE INDEX "recipes_link_only_idx" ON "recipes" USING btree ("link_only");
  CREATE INDEX "recipes_image_idx" ON "recipes" USING btree ("image_id");
  CREATE INDEX "recipes_prep_time_minutes_idx" ON "recipes" USING btree ("prep_time_minutes");
  CREATE INDEX "recipes_total_time_minutes_idx" ON "recipes" USING btree ("total_time_minutes");
  CREATE INDEX "recipes_course_idx" ON "recipes" USING btree ("course");
  CREATE INDEX "recipes_cuisine_idx" ON "recipes" USING btree ("cuisine");
  CREATE INDEX "payload_locked_documents_rels_source_snapshots_id_idx" ON "payload_locked_documents_rels" USING btree ("source_snapshots_id");
  CREATE INDEX "payload_locked_documents_rels_capture_drafts_id_idx" ON "payload_locked_documents_rels" USING btree ("capture_drafts_id");
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  DROP TYPE "public"."enum_payload_jobs_log_state";
  DROP TYPE "public"."enum_payload_jobs_task_slug";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'process-source-title');
  CREATE TYPE "public"."enum_payload_jobs_log_state" AS ENUM('failed', 'succeeded');
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'process-source-title');
  CREATE TABLE "payload_jobs_log" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"executed_at" timestamp(3) with time zone NOT NULL,
  	"completed_at" timestamp(3) with time zone NOT NULL,
  	"task_slug" "enum_payload_jobs_log_task_slug" NOT NULL,
  	"task_i_d" varchar NOT NULL,
  	"input" jsonb,
  	"output" jsonb,
  	"state" "enum_payload_jobs_log_state" NOT NULL,
  	"error" jsonb
  );
  
  CREATE TABLE "payload_jobs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"input" jsonb,
  	"completed_at" timestamp(3) with time zone,
  	"total_tried" numeric DEFAULT 0,
  	"has_error" boolean DEFAULT false,
  	"error" jsonb,
  	"task_slug" "enum_payload_jobs_task_slug",
  	"queue" varchar DEFAULT 'default',
  	"wait_until" timestamp(3) with time zone,
  	"processing" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "source_snapshots" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recipes_ingredients" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recipes_steps" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recipes_diets" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recipes_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_ingredients" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_steps" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_diets" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_texts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "source_snapshots" CASCADE;
  DROP TABLE "recipes_ingredients" CASCADE;
  DROP TABLE "recipes_steps" CASCADE;
  DROP TABLE "recipes_diets" CASCADE;
  DROP TABLE "recipes_texts" CASCADE;
  DROP TABLE "capture_drafts_ingredients" CASCADE;
  DROP TABLE "capture_drafts_steps" CASCADE;
  DROP TABLE "capture_drafts_diets" CASCADE;
  DROP TABLE "capture_drafts" CASCADE;
  DROP TABLE "capture_drafts_texts" CASCADE;
  ALTER TABLE "recipes" DROP CONSTRAINT "recipes_image_id_media_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_source_snapshots_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_capture_drafts_fk";
  
  DROP INDEX "media_source_url_idx";
  DROP INDEX "media_sizes_card_sizes_card_filename_idx";
  DROP INDEX "media_sizes_hero_sizes_hero_filename_idx";
  DROP INDEX "recipes_link_only_idx";
  DROP INDEX "recipes_image_idx";
  DROP INDEX "recipes_prep_time_minutes_idx";
  DROP INDEX "recipes_total_time_minutes_idx";
  DROP INDEX "recipes_course_idx";
  DROP INDEX "recipes_cuisine_idx";
  DROP INDEX "payload_locked_documents_rels_source_snapshots_id_idx";
  DROP INDEX "payload_locked_documents_rels_capture_drafts_id_idx";
  ALTER TABLE "media" ALTER COLUMN "alt" SET NOT NULL;
  ALTER TABLE "payload_jobs_log" ADD CONSTRAINT "payload_jobs_log_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."payload_jobs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_jobs_log_order_idx" ON "payload_jobs_log" USING btree ("_order");
  CREATE INDEX "payload_jobs_log_parent_id_idx" ON "payload_jobs_log" USING btree ("_parent_id");
  CREATE INDEX "payload_jobs_completed_at_idx" ON "payload_jobs" USING btree ("completed_at");
  CREATE INDEX "payload_jobs_total_tried_idx" ON "payload_jobs" USING btree ("total_tried");
  CREATE INDEX "payload_jobs_has_error_idx" ON "payload_jobs" USING btree ("has_error");
  CREATE INDEX "payload_jobs_task_slug_idx" ON "payload_jobs" USING btree ("task_slug");
  CREATE INDEX "payload_jobs_queue_idx" ON "payload_jobs" USING btree ("queue");
  CREATE INDEX "payload_jobs_wait_until_idx" ON "payload_jobs" USING btree ("wait_until");
  CREATE INDEX "payload_jobs_processing_idx" ON "payload_jobs" USING btree ("processing");
  CREATE INDEX "payload_jobs_updated_at_idx" ON "payload_jobs" USING btree ("updated_at");
  CREATE INDEX "payload_jobs_created_at_idx" ON "payload_jobs" USING btree ("created_at");
  ALTER TABLE "media" DROP COLUMN "source_url";
  ALTER TABLE "media" DROP COLUMN "sizes_card_url";
  ALTER TABLE "media" DROP COLUMN "sizes_card_width";
  ALTER TABLE "media" DROP COLUMN "sizes_card_height";
  ALTER TABLE "media" DROP COLUMN "sizes_card_mime_type";
  ALTER TABLE "media" DROP COLUMN "sizes_card_filesize";
  ALTER TABLE "media" DROP COLUMN "sizes_card_filename";
  ALTER TABLE "media" DROP COLUMN "sizes_hero_url";
  ALTER TABLE "media" DROP COLUMN "sizes_hero_width";
  ALTER TABLE "media" DROP COLUMN "sizes_hero_height";
  ALTER TABLE "media" DROP COLUMN "sizes_hero_mime_type";
  ALTER TABLE "media" DROP COLUMN "sizes_hero_filesize";
  ALTER TABLE "media" DROP COLUMN "sizes_hero_filename";
  ALTER TABLE "recipes" DROP COLUMN "link_only";
  ALTER TABLE "recipes" DROP COLUMN "description";
  ALTER TABLE "recipes" DROP COLUMN "image_id";
  ALTER TABLE "recipes" DROP COLUMN "image_url";
  ALTER TABLE "recipes" DROP COLUMN "servings";
  ALTER TABLE "recipes" DROP COLUMN "yield_text";
  ALTER TABLE "recipes" DROP COLUMN "prep_time_minutes";
  ALTER TABLE "recipes" DROP COLUMN "cook_time_minutes";
  ALTER TABLE "recipes" DROP COLUMN "total_time_minutes";
  ALTER TABLE "recipes" DROP COLUMN "course";
  ALTER TABLE "recipes" DROP COLUMN "cuisine";
  ALTER TABLE "recipes" DROP COLUMN "difficulty";
  ALTER TABLE "recipes" DROP COLUMN "notes";
  ALTER TABLE "recipes" DROP COLUMN "publisher";
  ALTER TABLE "recipes" DROP COLUMN "creator_name";
  ALTER TABLE "recipes" DROP COLUMN "instructions_handoff";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "source_snapshots_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "capture_drafts_id";
  DROP TYPE "public"."enum_recipes_diets";
  DROP TYPE "public"."enum_recipes_difficulty";
  DROP TYPE "public"."enum_capture_drafts_diets";
  DROP TYPE "public"."enum_capture_drafts_status";
  DROP TYPE "public"."enum_capture_drafts_difficulty";`)
}
