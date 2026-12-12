import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "cook_soon_votes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"recipe_id" integer NOT NULL,
  	"membership_id" integer NOT NULL,
  	"ended_by_cooking_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "planned_recipes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"recipe_id" integer NOT NULL,
  	"planned_on" timestamp(3) with time zone NOT NULL,
  	"cooking_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "cook_soon_votes_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "planned_recipes_id" integer;
  ALTER TABLE "cook_soon_votes" ADD CONSTRAINT "cook_soon_votes_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cook_soon_votes" ADD CONSTRAINT "cook_soon_votes_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cook_soon_votes" ADD CONSTRAINT "cook_soon_votes_membership_id_household_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."household_memberships"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cook_soon_votes" ADD CONSTRAINT "cook_soon_votes_ended_by_cooking_id_cookings_id_fk" FOREIGN KEY ("ended_by_cooking_id") REFERENCES "public"."cookings"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "planned_recipes" ADD CONSTRAINT "planned_recipes_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "planned_recipes" ADD CONSTRAINT "planned_recipes_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "planned_recipes" ADD CONSTRAINT "planned_recipes_cooking_id_cookings_id_fk" FOREIGN KEY ("cooking_id") REFERENCES "public"."cookings"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "cook_soon_votes_household_idx" ON "cook_soon_votes" USING btree ("household_id");
  CREATE INDEX "cook_soon_votes_recipe_idx" ON "cook_soon_votes" USING btree ("recipe_id");
  CREATE INDEX "cook_soon_votes_membership_idx" ON "cook_soon_votes" USING btree ("membership_id");
  CREATE INDEX "cook_soon_votes_ended_by_cooking_idx" ON "cook_soon_votes" USING btree ("ended_by_cooking_id");
  CREATE INDEX "cook_soon_votes_updated_at_idx" ON "cook_soon_votes" USING btree ("updated_at");
  CREATE INDEX "cook_soon_votes_created_at_idx" ON "cook_soon_votes" USING btree ("created_at");
  CREATE INDEX "planned_recipes_household_idx" ON "planned_recipes" USING btree ("household_id");
  CREATE INDEX "planned_recipes_recipe_idx" ON "planned_recipes" USING btree ("recipe_id");
  CREATE INDEX "planned_recipes_planned_on_idx" ON "planned_recipes" USING btree ("planned_on");
  CREATE INDEX "planned_recipes_cooking_idx" ON "planned_recipes" USING btree ("cooking_id");
  CREATE INDEX "planned_recipes_updated_at_idx" ON "planned_recipes" USING btree ("updated_at");
  CREATE INDEX "planned_recipes_created_at_idx" ON "planned_recipes" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_cook_soon_votes_fk" FOREIGN KEY ("cook_soon_votes_id") REFERENCES "public"."cook_soon_votes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_planned_recipes_fk" FOREIGN KEY ("planned_recipes_id") REFERENCES "public"."planned_recipes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_cook_soon_votes_id_idx" ON "payload_locked_documents_rels" USING btree ("cook_soon_votes_id");
  CREATE INDEX "payload_locked_documents_rels_planned_recipes_id_idx" ON "payload_locked_documents_rels" USING btree ("planned_recipes_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cook_soon_votes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "planned_recipes" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "cook_soon_votes" CASCADE;
  DROP TABLE "planned_recipes" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_cook_soon_votes_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_planned_recipes_fk";
  
  DROP INDEX "payload_locked_documents_rels_cook_soon_votes_id_idx";
  DROP INDEX "payload_locked_documents_rels_planned_recipes_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "cook_soon_votes_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "planned_recipes_id";`)
}
