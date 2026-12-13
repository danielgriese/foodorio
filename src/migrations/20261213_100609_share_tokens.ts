import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "share_tokens" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"membership_id" integer NOT NULL,
  	"token_hash" varchar NOT NULL,
  	"last_used_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "share_tokens_id" integer;
  ALTER TABLE "share_tokens" ADD CONSTRAINT "share_tokens_membership_id_household_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."household_memberships"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "share_tokens_membership_idx" ON "share_tokens" USING btree ("membership_id");
  CREATE UNIQUE INDEX "share_tokens_token_hash_idx" ON "share_tokens" USING btree ("token_hash");
  CREATE INDEX "share_tokens_updated_at_idx" ON "share_tokens" USING btree ("updated_at");
  CREATE INDEX "share_tokens_created_at_idx" ON "share_tokens" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_share_tokens_fk" FOREIGN KEY ("share_tokens_id") REFERENCES "public"."share_tokens"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_share_tokens_id_idx" ON "payload_locked_documents_rels" USING btree ("share_tokens_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "share_tokens" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "share_tokens" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_share_tokens_fk";
  
  DROP INDEX "payload_locked_documents_rels_share_tokens_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "share_tokens_id";`)
}
