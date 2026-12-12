import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

import { courseFromText, cuisineFromText } from '../recipes/recipe-classification'

type Db = MigrateUpArgs['db']

/**
 * Course and cuisine become preset choices. Stored free text maps to a
 * preset when it matches after normalisation (case, German and English
 * synonyms such as "Hauptgericht" -> main, "Italienisch" -> italian);
 * any other text becomes empty. Runs before the column type changes.
 */
async function mapToPresets(
  db: Db,
  table: 'recipes' | 'capture_drafts',
  column: 'course' | 'cuisine',
  toPreset: (text: string) => string | null,
): Promise<void> {
  const result = await db.execute(
    sql`SELECT DISTINCT ${sql.identifier(column)} AS value FROM ${sql.identifier(table)} WHERE ${sql.identifier(column)} IS NOT NULL`,
  )

  for (const row of result.rows as { value: string }[]) {
    await db.execute(
      sql`UPDATE ${sql.identifier(table)} SET ${sql.identifier(column)} = ${toPreset(row.value)} WHERE ${sql.identifier(column)} = ${row.value}`,
    )
  }
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  for (const table of ['recipes', 'capture_drafts'] as const) {
    await mapToPresets(db, table, 'course', courseFromText)
    await mapToPresets(db, table, 'cuisine', cuisineFromText)
  }

  await db.execute(sql`
   CREATE TYPE "public"."enum_recipes_course" AS ENUM('breakfast', 'starter', 'soup', 'salad', 'main', 'side', 'dessert', 'baking', 'snack', 'drink', 'sauce');
  CREATE TYPE "public"."enum_recipes_cuisine" AS ENUM('german', 'austrian', 'italian', 'french', 'spanish', 'greek', 'turkish', 'middleEastern', 'northAfrican', 'indian', 'chinese', 'japanese', 'korean', 'thai', 'vietnamese', 'mexican', 'latinAmerican', 'american', 'british', 'scandinavian', 'easternEuropean', 'mediterranean', 'other');
  CREATE TYPE "public"."enum_capture_drafts_course" AS ENUM('breakfast', 'starter', 'soup', 'salad', 'main', 'side', 'dessert', 'baking', 'snack', 'drink', 'sauce');
  CREATE TYPE "public"."enum_capture_drafts_cuisine" AS ENUM('german', 'austrian', 'italian', 'french', 'spanish', 'greek', 'turkish', 'middleEastern', 'northAfrican', 'indian', 'chinese', 'japanese', 'korean', 'thai', 'vietnamese', 'mexican', 'latinAmerican', 'american', 'british', 'scandinavian', 'easternEuropean', 'mediterranean', 'other');
  ALTER TABLE "recipes" ALTER COLUMN "course" SET DATA TYPE "public"."enum_recipes_course" USING "course"::"public"."enum_recipes_course";
  ALTER TABLE "recipes" ALTER COLUMN "cuisine" SET DATA TYPE "public"."enum_recipes_cuisine" USING "cuisine"::"public"."enum_recipes_cuisine";
  ALTER TABLE "capture_drafts" ALTER COLUMN "course" SET DATA TYPE "public"."enum_capture_drafts_course" USING "course"::"public"."enum_capture_drafts_course";
  ALTER TABLE "capture_drafts" ALTER COLUMN "cuisine" SET DATA TYPE "public"."enum_capture_drafts_cuisine" USING "cuisine"::"public"."enum_capture_drafts_cuisine";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "recipes" ALTER COLUMN "course" SET DATA TYPE varchar;
  ALTER TABLE "recipes" ALTER COLUMN "cuisine" SET DATA TYPE varchar;
  ALTER TABLE "capture_drafts" ALTER COLUMN "course" SET DATA TYPE varchar;
  ALTER TABLE "capture_drafts" ALTER COLUMN "cuisine" SET DATA TYPE varchar;
  DROP TYPE "public"."enum_recipes_course";
  DROP TYPE "public"."enum_recipes_cuisine";
  DROP TYPE "public"."enum_capture_drafts_course";
  DROP TYPE "public"."enum_capture_drafts_cuisine";`)
}
