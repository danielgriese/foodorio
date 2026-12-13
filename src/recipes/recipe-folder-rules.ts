import type { PayloadRequest } from "payload";

import { relationshipId } from "../access/household-access";
import { memberMessage } from "../i18n/server-messages";

/**
 * Rules of a Recipe folder (see CONTEXT.md and ADR-0008), shared by the
 * collections and the Recipe-folder operations.
 */

export const RECIPE_FOLDER_NAME_MAX = 30;

/** The stored name: trimmed, inner white space collapsed, 1 to 30 characters. */
export function normalizeRecipeFolderName(name: unknown): string {
  const normalized =
    typeof name === "string" ? name.normalize("NFC").replace(/\s+/g, " ").trim() : "";

  if (!normalized) {
    throw new Error(memberMessage("folders.nameMissing"));
  }

  if ([...normalized].length > RECIPE_FOLDER_NAME_MAX) {
    throw new Error(
      memberMessage("folders.nameTooLong", { max: RECIPE_FOLDER_NAME_MAX }),
    );
  }

  return normalized;
}

/**
 * One key per Household and name, without regard to upper and lower case:
 * "kids" and "Kids" give the same key. The collection keeps it unique.
 */
export function recipeFolderNameKey(
  householdId: number | string,
  name: string,
): string {
  return `${householdId}:${name.toLocaleLowerCase("en")}`;
}

type FolderValue = number | string | { id: number | string };

export function folderIds(
  values: readonly FolderValue[] | null | undefined,
): number[] {
  return [...new Set((values ?? []).map((value) => Number(relationshipId(value))))];
}

/**
 * Only Recipe folders of the record's own Household are valid. A missing
 * folder and a folder of another Household give the same error, so the
 * error tells nothing about other Households.
 */
export async function requireHouseholdFolders(
  req: PayloadRequest,
  householdId: number | string,
  values: readonly FolderValue[] | null | undefined,
): Promise<number[]> {
  const ids = folderIds(values);

  if (ids.length === 0) {
    return ids;
  }

  const folders = await req.payload.find({
    collection: "recipe-folders",
    where: {
      and: [{ id: { in: ids } }, { household: { equals: householdId } }],
    },
    limit: ids.length,
    depth: 0,
    overrideAccess: true,
    req,
  });

  if (folders.docs.length !== ids.length) {
    throw new Error(memberMessage("folders.missing"));
  }

  return ids;
}
