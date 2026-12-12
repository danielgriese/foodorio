import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_product_accesses_access_key_source" AS ENUM('env', 'app');
  ALTER TABLE "product_accesses" ADD COLUMN "access_key_source" "enum_product_accesses_access_key_source" DEFAULT 'env';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "product_accesses" DROP COLUMN "access_key_source";
  DROP TYPE "public"."enum_product_accesses_access_key_source";`)
}
