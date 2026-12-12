import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_capture_drafts_link_search_state" AS ENUM('found', 'paywalled', 'gated', 'blocked', 'notFound', 'noWebsite', 'candidates', 'failed');
  CREATE TYPE "public"."enum_capture_drafts_link_search_rerun" AS ENUM('pick', 'search');
  CREATE TYPE "public"."enum_creator_websites_platform" AS ENUM('instagram');
  CREATE TYPE "public"."enum_creator_websites_learned_from" AS ENUM('search', 'member');
  CREATE TABLE "recipes_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"sources_id" integer
  );
  
  CREATE TABLE "capture_drafts_link_search_candidates" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"url" varchar NOT NULL,
  	"title" varchar
  );
  
  CREATE TABLE "creator_websites" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"platform" "enum_creator_websites_platform" DEFAULT 'instagram' NOT NULL,
  	"handle" varchar NOT NULL,
  	"website_url" varchar NOT NULL,
  	"learned_from" "enum_creator_websites_learned_from" DEFAULT 'search' NOT NULL,
  	"identity_key" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "sources" ADD COLUMN "creator_handle" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "linked_url" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "linked_normalized_url" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "linked_content" boolean DEFAULT false;
  ALTER TABLE "capture_drafts" ADD COLUMN "creator_handle" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_state" "enum_capture_drafts_link_search_state";
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_message" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_site" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_handle" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_dish_name" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_caption" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_rerun" "enum_capture_drafts_link_search_rerun";
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_picked_url" varchar;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_fetches" numeric;
  ALTER TABLE "capture_drafts" ADD COLUMN "link_search_duration_ms" numeric;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "creator_websites_id" integer;
  ALTER TABLE "recipes_rels" ADD CONSTRAINT "recipes_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipes_rels" ADD CONSTRAINT "recipes_rels_sources_fk" FOREIGN KEY ("sources_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_link_search_candidates" ADD CONSTRAINT "capture_drafts_link_search_candidates_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."capture_drafts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "creator_websites" ADD CONSTRAINT "creator_websites_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "recipes_rels_order_idx" ON "recipes_rels" USING btree ("order");
  CREATE INDEX "recipes_rels_parent_idx" ON "recipes_rels" USING btree ("parent_id");
  CREATE INDEX "recipes_rels_path_idx" ON "recipes_rels" USING btree ("path");
  CREATE INDEX "recipes_rels_sources_id_idx" ON "recipes_rels" USING btree ("sources_id");
  CREATE INDEX "capture_drafts_link_search_candidates_order_idx" ON "capture_drafts_link_search_candidates" USING btree ("_order");
  CREATE INDEX "capture_drafts_link_search_candidates_parent_id_idx" ON "capture_drafts_link_search_candidates" USING btree ("_parent_id");
  CREATE INDEX "creator_websites_household_idx" ON "creator_websites" USING btree ("household_id");
  CREATE UNIQUE INDEX "creator_websites_identity_key_idx" ON "creator_websites" USING btree ("identity_key");
  CREATE INDEX "creator_websites_updated_at_idx" ON "creator_websites" USING btree ("updated_at");
  CREATE INDEX "creator_websites_created_at_idx" ON "creator_websites" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_creator_websites_fk" FOREIGN KEY ("creator_websites_id") REFERENCES "public"."creator_websites"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "capture_drafts_linked_normalized_url_idx" ON "capture_drafts" USING btree ("linked_normalized_url");
  CREATE INDEX "payload_locked_documents_rels_creator_websites_id_idx" ON "payload_locked_documents_rels" USING btree ("creator_websites_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "recipes_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "capture_drafts_link_search_candidates" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "creator_websites" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "recipes_rels" CASCADE;
  DROP TABLE "capture_drafts_link_search_candidates" CASCADE;
  DROP TABLE "creator_websites" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_creator_websites_fk";
  
  DROP INDEX "capture_drafts_linked_normalized_url_idx";
  DROP INDEX "payload_locked_documents_rels_creator_websites_id_idx";
  ALTER TABLE "sources" DROP COLUMN "creator_handle";
  ALTER TABLE "capture_drafts" DROP COLUMN "linked_url";
  ALTER TABLE "capture_drafts" DROP COLUMN "linked_normalized_url";
  ALTER TABLE "capture_drafts" DROP COLUMN "linked_content";
  ALTER TABLE "capture_drafts" DROP COLUMN "creator_handle";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_state";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_message";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_site";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_handle";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_dish_name";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_caption";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_rerun";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_picked_url";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_fetches";
  ALTER TABLE "capture_drafts" DROP COLUMN "link_search_duration_ms";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "creator_websites_id";
  DROP TYPE "public"."enum_capture_drafts_link_search_state";
  DROP TYPE "public"."enum_capture_drafts_link_search_rerun";
  DROP TYPE "public"."enum_creator_websites_platform";
  DROP TYPE "public"."enum_creator_websites_learned_from";`)
}
