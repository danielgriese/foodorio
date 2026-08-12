import { lexicalEditor } from "@payloadcms/richtext-lexical";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildConfig } from "payload";
import sharp from "sharp";

import { Media } from "./collections/Media";
import { HouseholdMemberships } from "./collections/HouseholdMemberships";
import { Households } from "./collections/Households";
import { ProductAccesses } from "./collections/ProductAccesses";
import { Users } from "./collections/Users";
import { databaseAdapter } from "./payload/database";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: dirname,
    },
  },
  collections: [Users, Media, Households, HouseholdMemberships, ProductAccesses],
  db: databaseAdapter,
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || "",
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
});
