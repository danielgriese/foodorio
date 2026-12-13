import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "recipe_folders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"name_key" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "recipes_rels" ADD COLUMN "recipe_folders_id" integer;
  ALTER TABLE "capture_drafts_rels" ADD COLUMN "recipe_folders_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "recipe_folders_id" integer;
  ALTER TABLE "recipe_folders" ADD CONSTRAINT "recipe_folders_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "recipe_folders_household_idx" ON "recipe_folders" USING btree ("household_id");
  CREATE UNIQUE INDEX "recipe_folders_name_key_idx" ON "recipe_folders" USING btree ("name_key");
  CREATE INDEX "recipe_folders_updated_at_idx" ON "recipe_folders" USING btree ("updated_at");
  CREATE INDEX "recipe_folders_created_at_idx" ON "recipe_folders" USING btree ("created_at");
  ALTER TABLE "recipes_rels" ADD CONSTRAINT "recipes_rels_recipe_folders_fk" FOREIGN KEY ("recipe_folders_id") REFERENCES "public"."recipe_folders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "capture_drafts_rels" ADD CONSTRAINT "capture_drafts_rels_recipe_folders_fk" FOREIGN KEY ("recipe_folders_id") REFERENCES "public"."recipe_folders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_recipe_folders_fk" FOREIGN KEY ("recipe_folders_id") REFERENCES "public"."recipe_folders"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "recipes_rels_recipe_folders_id_idx" ON "recipes_rels" USING btree ("recipe_folders_id");
  CREATE INDEX "capture_drafts_rels_recipe_folders_id_idx" ON "capture_drafts_rels" USING btree ("recipe_folders_id");
  CREATE INDEX "payload_locked_documents_rels_recipe_folders_id_idx" ON "payload_locked_documents_rels" USING btree ("recipe_folders_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "recipe_folders" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "recipe_folders" CASCADE;
  ALTER TABLE "recipes_rels" DROP CONSTRAINT "recipes_rels_recipe_folders_fk";
  
  ALTER TABLE "capture_drafts_rels" DROP CONSTRAINT "capture_drafts_rels_recipe_folders_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_recipe_folders_fk";
  
  DROP INDEX "recipes_rels_recipe_folders_id_idx";
  DROP INDEX "capture_drafts_rels_recipe_folders_id_idx";
  DROP INDEX "payload_locked_documents_rels_recipe_folders_id_idx";
  ALTER TABLE "recipes_rels" DROP COLUMN "recipe_folders_id";
  ALTER TABLE "capture_drafts_rels" DROP COLUMN "recipe_folders_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "recipe_folders_id";`)
}
