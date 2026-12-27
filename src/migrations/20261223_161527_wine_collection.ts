import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_grapes_aliases_language" AS ENUM('en', 'de', 'fr', 'it');
  CREATE TYPE "public"."enum_grapes_colour" AS ENUM('red', 'white', 'pink');
  CREATE TYPE "public"."enum_wines_estimates" AS ENUM('style', 'grapes', 'region', 'country', 'appellation');
  CREATE TYPE "public"."enum_wines_style" AS ENUM('red', 'white', 'rose', 'sparkling', 'sweet', 'fortified', 'orange');
  CREATE TYPE "public"."enum_wines_country" AS ENUM('AR', 'AM', 'AU', 'AT', 'BE', 'BR', 'BG', 'CA', 'CL', 'CN', 'HR', 'CY', 'CZ', 'DK', 'FR', 'GE', 'DE', 'GR', 'HU', 'IN', 'IL', 'IT', 'JP', 'LB', 'LU', 'MK', 'MX', 'MD', 'ME', 'MA', 'NL', 'NZ', 'PE', 'PL', 'PT', 'RO', 'RS', 'SK', 'SI', 'ZA', 'ES', 'SE', 'CH', 'TN', 'TR', 'GB', 'US', 'UA', 'UY');
  CREATE TYPE "public"."enum_wines_judgment" AS ENUM('unrated', 'notForUs', 'good', 'favorite');
  CREATE TABLE "grapes_aliases" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"language" "enum_grapes_aliases_language" NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "grapes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"colour" "enum_grapes_colour" NOT NULL,
  	"vivc" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "wines_grapes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"share" numeric,
  	"grape_id" integer
  );
  
  CREATE TABLE "wines_estimates" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_wines_estimates",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "wines" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"producer" varchar NOT NULL,
  	"name" varchar,
  	"identity_key" varchar NOT NULL,
  	"style" "enum_wines_style",
  	"region" varchar,
  	"country" "enum_wines_country",
  	"appellation" varchar,
  	"judgment" "enum_wines_judgment" DEFAULT 'unrated' NOT NULL,
  	"front_image_id" integer,
  	"back_image_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "wine_shops" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"name" varchar NOT NULL,
  	"name_key" varchar NOT NULL,
  	"url" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "wine_purchases" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"wine_id" integer NOT NULL,
  	"count" numeric NOT NULL,
  	"vintage" numeric,
  	"shop_id" integer,
  	"price_per_bottle" numeric,
  	"purchased_on" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "wine_bottles" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"wine_id" integer NOT NULL,
  	"vintage" numeric,
  	"purchase_id" integer,
  	"taken_out_on" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "wine_notes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"household_id" integer NOT NULL,
  	"wine_id" integer NOT NULL,
  	"membership_id" integer NOT NULL,
  	"text" varchar,
  	"vintage" numeric,
  	"noted_on" timestamp(3) with time zone,
  	"place" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "grapes_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "wines_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "wine_shops_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "wine_purchases_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "wine_bottles_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "wine_notes_id" integer;
  ALTER TABLE "grapes_aliases" ADD CONSTRAINT "grapes_aliases_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."grapes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "wines_grapes" ADD CONSTRAINT "wines_grapes_grape_id_grapes_id_fk" FOREIGN KEY ("grape_id") REFERENCES "public"."grapes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wines_grapes" ADD CONSTRAINT "wines_grapes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."wines"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "wines_estimates" ADD CONSTRAINT "wines_estimates_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."wines"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "wines" ADD CONSTRAINT "wines_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wines" ADD CONSTRAINT "wines_front_image_id_media_id_fk" FOREIGN KEY ("front_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wines" ADD CONSTRAINT "wines_back_image_id_media_id_fk" FOREIGN KEY ("back_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_shops" ADD CONSTRAINT "wine_shops_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_purchases" ADD CONSTRAINT "wine_purchases_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_purchases" ADD CONSTRAINT "wine_purchases_wine_id_wines_id_fk" FOREIGN KEY ("wine_id") REFERENCES "public"."wines"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_purchases" ADD CONSTRAINT "wine_purchases_shop_id_wine_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."wine_shops"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_bottles" ADD CONSTRAINT "wine_bottles_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_bottles" ADD CONSTRAINT "wine_bottles_wine_id_wines_id_fk" FOREIGN KEY ("wine_id") REFERENCES "public"."wines"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_bottles" ADD CONSTRAINT "wine_bottles_purchase_id_wine_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."wine_purchases"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_notes" ADD CONSTRAINT "wine_notes_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_notes" ADD CONSTRAINT "wine_notes_wine_id_wines_id_fk" FOREIGN KEY ("wine_id") REFERENCES "public"."wines"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "wine_notes" ADD CONSTRAINT "wine_notes_membership_id_household_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."household_memberships"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "grapes_aliases_order_idx" ON "grapes_aliases" USING btree ("_order");
  CREATE INDEX "grapes_aliases_parent_id_idx" ON "grapes_aliases" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "grapes_key_idx" ON "grapes" USING btree ("key");
  CREATE INDEX "grapes_updated_at_idx" ON "grapes" USING btree ("updated_at");
  CREATE INDEX "grapes_created_at_idx" ON "grapes" USING btree ("created_at");
  CREATE INDEX "wines_grapes_order_idx" ON "wines_grapes" USING btree ("_order");
  CREATE INDEX "wines_grapes_parent_id_idx" ON "wines_grapes" USING btree ("_parent_id");
  CREATE INDEX "wines_grapes_grape_idx" ON "wines_grapes" USING btree ("grape_id");
  CREATE INDEX "wines_estimates_order_idx" ON "wines_estimates" USING btree ("order");
  CREATE INDEX "wines_estimates_parent_idx" ON "wines_estimates" USING btree ("parent_id");
  CREATE INDEX "wines_household_idx" ON "wines" USING btree ("household_id");
  CREATE UNIQUE INDEX "wines_identity_key_idx" ON "wines" USING btree ("identity_key");
  CREATE INDEX "wines_front_image_idx" ON "wines" USING btree ("front_image_id");
  CREATE INDEX "wines_back_image_idx" ON "wines" USING btree ("back_image_id");
  CREATE INDEX "wines_updated_at_idx" ON "wines" USING btree ("updated_at");
  CREATE INDEX "wines_created_at_idx" ON "wines" USING btree ("created_at");
  CREATE INDEX "wine_shops_household_idx" ON "wine_shops" USING btree ("household_id");
  CREATE UNIQUE INDEX "wine_shops_name_key_idx" ON "wine_shops" USING btree ("name_key");
  CREATE INDEX "wine_shops_updated_at_idx" ON "wine_shops" USING btree ("updated_at");
  CREATE INDEX "wine_shops_created_at_idx" ON "wine_shops" USING btree ("created_at");
  CREATE INDEX "wine_purchases_household_idx" ON "wine_purchases" USING btree ("household_id");
  CREATE INDEX "wine_purchases_wine_idx" ON "wine_purchases" USING btree ("wine_id");
  CREATE INDEX "wine_purchases_shop_idx" ON "wine_purchases" USING btree ("shop_id");
  CREATE INDEX "wine_purchases_updated_at_idx" ON "wine_purchases" USING btree ("updated_at");
  CREATE INDEX "wine_purchases_created_at_idx" ON "wine_purchases" USING btree ("created_at");
  CREATE INDEX "wine_bottles_household_idx" ON "wine_bottles" USING btree ("household_id");
  CREATE INDEX "wine_bottles_wine_idx" ON "wine_bottles" USING btree ("wine_id");
  CREATE INDEX "wine_bottles_purchase_idx" ON "wine_bottles" USING btree ("purchase_id");
  CREATE INDEX "wine_bottles_taken_out_on_idx" ON "wine_bottles" USING btree ("taken_out_on");
  CREATE INDEX "wine_bottles_updated_at_idx" ON "wine_bottles" USING btree ("updated_at");
  CREATE INDEX "wine_bottles_created_at_idx" ON "wine_bottles" USING btree ("created_at");
  CREATE INDEX "wine_notes_household_idx" ON "wine_notes" USING btree ("household_id");
  CREATE INDEX "wine_notes_wine_idx" ON "wine_notes" USING btree ("wine_id");
  CREATE INDEX "wine_notes_membership_idx" ON "wine_notes" USING btree ("membership_id");
  CREATE INDEX "wine_notes_updated_at_idx" ON "wine_notes" USING btree ("updated_at");
  CREATE INDEX "wine_notes_created_at_idx" ON "wine_notes" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_grapes_fk" FOREIGN KEY ("grapes_id") REFERENCES "public"."grapes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_wines_fk" FOREIGN KEY ("wines_id") REFERENCES "public"."wines"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_wine_shops_fk" FOREIGN KEY ("wine_shops_id") REFERENCES "public"."wine_shops"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_wine_purchases_fk" FOREIGN KEY ("wine_purchases_id") REFERENCES "public"."wine_purchases"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_wine_bottles_fk" FOREIGN KEY ("wine_bottles_id") REFERENCES "public"."wine_bottles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_wine_notes_fk" FOREIGN KEY ("wine_notes_id") REFERENCES "public"."wine_notes"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_grapes_id_idx" ON "payload_locked_documents_rels" USING btree ("grapes_id");
  CREATE INDEX "payload_locked_documents_rels_wines_id_idx" ON "payload_locked_documents_rels" USING btree ("wines_id");
  CREATE INDEX "payload_locked_documents_rels_wine_shops_id_idx" ON "payload_locked_documents_rels" USING btree ("wine_shops_id");
  CREATE INDEX "payload_locked_documents_rels_wine_purchases_id_idx" ON "payload_locked_documents_rels" USING btree ("wine_purchases_id");
  CREATE INDEX "payload_locked_documents_rels_wine_bottles_id_idx" ON "payload_locked_documents_rels" USING btree ("wine_bottles_id");
  CREATE INDEX "payload_locked_documents_rels_wine_notes_id_idx" ON "payload_locked_documents_rels" USING btree ("wine_notes_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "grapes_aliases" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "grapes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wines_grapes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wines_estimates" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wines" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wine_shops" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wine_purchases" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wine_bottles" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "wine_notes" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "grapes_aliases" CASCADE;
  DROP TABLE "grapes" CASCADE;
  DROP TABLE "wines_grapes" CASCADE;
  DROP TABLE "wines_estimates" CASCADE;
  DROP TABLE "wines" CASCADE;
  DROP TABLE "wine_shops" CASCADE;
  DROP TABLE "wine_purchases" CASCADE;
  DROP TABLE "wine_bottles" CASCADE;
  DROP TABLE "wine_notes" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_grapes_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_wines_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_wine_shops_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_wine_purchases_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_wine_bottles_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_wine_notes_fk";
  
  DROP INDEX "payload_locked_documents_rels_grapes_id_idx";
  DROP INDEX "payload_locked_documents_rels_wines_id_idx";
  DROP INDEX "payload_locked_documents_rels_wine_shops_id_idx";
  DROP INDEX "payload_locked_documents_rels_wine_purchases_id_idx";
  DROP INDEX "payload_locked_documents_rels_wine_bottles_id_idx";
  DROP INDEX "payload_locked_documents_rels_wine_notes_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "grapes_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "wines_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "wine_shops_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "wine_purchases_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "wine_bottles_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "wine_notes_id";
  DROP TYPE "public"."enum_grapes_aliases_language";
  DROP TYPE "public"."enum_grapes_colour";
  DROP TYPE "public"."enum_wines_estimates";
  DROP TYPE "public"."enum_wines_style";
  DROP TYPE "public"."enum_wines_country";
  DROP TYPE "public"."enum_wines_judgment";`)
}
