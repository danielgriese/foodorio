import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_household_memberships_language" AS ENUM('de', 'en');
  CREATE TYPE "public"."enum_recipe_translations_language" AS ENUM('de', 'en');
  CREATE TABLE "recipe_translations_ingredients" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"text" varchar NOT NULL,
  	"name" varchar,
  	"qualifiers" varchar,
  	"kept_original" boolean DEFAULT false
  );
  
  CREATE TABLE "recipe_translations_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"text" varchar NOT NULL,
  	"kept_original" boolean DEFAULT false
  );
  
  CREATE TABLE "recipe_translations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"recipe_id" integer NOT NULL,
  	"language" "enum_recipe_translations_language" NOT NULL,
  	"key" varchar NOT NULL,
  	"source_language" varchar,
  	"title" varchar NOT NULL,
  	"description" varchar,
  	"notes" varchar,
  	"source_hash" varchar NOT NULL,
  	"model" varchar,
  	"translated_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "household_memberships" ADD COLUMN "language" "enum_household_memberships_language" DEFAULT 'de';
  ALTER TABLE "recipes" ADD COLUMN "language" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "recipe_translations_id" integer;
  ALTER TABLE "recipe_translations_ingredients" ADD CONSTRAINT "recipe_translations_ingredients_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."recipe_translations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipe_translations_steps" ADD CONSTRAINT "recipe_translations_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."recipe_translations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "recipe_translations" ADD CONSTRAINT "recipe_translations_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "recipe_translations" ADD CONSTRAINT "recipe_translations_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "recipe_translations_ingredients_order_idx" ON "recipe_translations_ingredients" USING btree ("_order");
  CREATE INDEX "recipe_translations_ingredients_parent_id_idx" ON "recipe_translations_ingredients" USING btree ("_parent_id");
  CREATE INDEX "recipe_translations_steps_order_idx" ON "recipe_translations_steps" USING btree ("_order");
  CREATE INDEX "recipe_translations_steps_parent_id_idx" ON "recipe_translations_steps" USING btree ("_parent_id");
  CREATE INDEX "recipe_translations_household_idx" ON "recipe_translations" USING btree ("household_id");
  CREATE INDEX "recipe_translations_recipe_idx" ON "recipe_translations" USING btree ("recipe_id");
  CREATE UNIQUE INDEX "recipe_translations_key_idx" ON "recipe_translations" USING btree ("key");
  CREATE INDEX "recipe_translations_updated_at_idx" ON "recipe_translations" USING btree ("updated_at");
  CREATE INDEX "recipe_translations_created_at_idx" ON "recipe_translations" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_recipe_translations_fk" FOREIGN KEY ("recipe_translations_id") REFERENCES "public"."recipe_translations"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_recipe_translations_id_idx" ON "payload_locked_documents_rels" USING btree ("recipe_translations_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "recipe_translations_ingredients" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recipe_translations_steps" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recipe_translations" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "recipe_translations_ingredients" CASCADE;
  DROP TABLE "recipe_translations_steps" CASCADE;
  DROP TABLE "recipe_translations" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_recipe_translations_fk";
  
  DROP INDEX "payload_locked_documents_rels_recipe_translations_id_idx";
  ALTER TABLE "household_memberships" DROP COLUMN "language";
  ALTER TABLE "recipes" DROP COLUMN "language";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "recipe_translations_id";
  DROP TYPE "public"."enum_household_memberships_language";
  DROP TYPE "public"."enum_recipe_translations_language";`)
}
