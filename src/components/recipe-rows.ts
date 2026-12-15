/** A heading applies to the following rows until another heading starts. */
export type RecipeRow = { id: number; kind: "heading" | "item"; text: string };

export function recipeRows(items: { heading?: string | null; text: string }[]): RecipeRow[] {
  const rows: RecipeRow[] = [];
  let previous = "";
  for (const item of items) {
    const heading = item.heading ?? "";
    if (heading !== previous) {
      rows.push({ id: rows.length, kind: "heading", text: heading });
      previous = heading;
    }
    rows.push({ id: rows.length, kind: "item", text: item.text });
  }
  return rows;
}

export function rowItems(rows: RecipeRow[]) {
  let heading: string | null = null;
  const items: { heading: string | null; text: string }[] = [];
  for (const row of rows) {
    const text = row.text.trim();
    if (row.kind === "heading") heading = text || null;
    else if (text) items.push({ heading, text });
  }
  return items;
}

export function pastedRows(text: string, startId: number): RecipeRow[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => ({
      id: startId + index,
      kind: line.startsWith("#") ? "heading" : "item",
      text: line.replace(/^#+\s*/, ""),
    }));
}
