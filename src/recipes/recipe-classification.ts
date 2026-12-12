/**
 * The classification vocabulary of a Recipe: the preset course, cuisine,
 * and occasion options, their labels, and the mapping of free text
 * (schema.org data, older stored values, German or English words) onto a
 * preset. Payload fields, the model output schema, GraphQL, the review/edit
 * form, and the Recipe library facets all read the lists from here.
 *
 * All values are optional. Text that matches no preset maps to null.
 */
export const RECIPE_COURSES = [
  "breakfast",
  "starter",
  "soup",
  "salad",
  "main",
  "side",
  "dessert",
  "baking",
  "snack",
  "drink",
  "sauce",
] as const;
export type RecipeCourse = (typeof RECIPE_COURSES)[number];

export const RECIPE_CUISINES = [
  "german",
  "austrian",
  "italian",
  "french",
  "spanish",
  "greek",
  "turkish",
  "middleEastern",
  "northAfrican",
  "indian",
  "chinese",
  "japanese",
  "korean",
  "thai",
  "vietnamese",
  "mexican",
  "latinAmerican",
  "american",
  "british",
  "scandinavian",
  "easternEuropean",
  "mediterranean",
  "other",
] as const;
export type RecipeCuisine = (typeof RECIPE_CUISINES)[number];

export const COURSE_LABELS: Record<RecipeCourse, string> = {
  breakfast: "Breakfast",
  starter: "Starter",
  soup: "Soup",
  salad: "Salad",
  main: "Main",
  side: "Side",
  dessert: "Dessert",
  baking: "Baking",
  snack: "Snack",
  drink: "Drink",
  sauce: "Sauce & basics",
};

export const CUISINE_LABELS: Record<RecipeCuisine, string> = {
  german: "German",
  austrian: "Austrian",
  italian: "Italian",
  french: "French",
  spanish: "Spanish",
  greek: "Greek",
  turkish: "Turkish",
  middleEastern: "Middle Eastern",
  northAfrican: "North African",
  indian: "Indian",
  chinese: "Chinese",
  japanese: "Japanese",
  korean: "Korean",
  thai: "Thai",
  vietnamese: "Vietnamese",
  mexican: "Mexican",
  latinAmerican: "Latin American",
  american: "American",
  british: "British",
  scandinavian: "Scandinavian",
  easternEuropean: "Eastern European",
  mediterranean: "Mediterranean",
  other: "Other",
};

/** Lower-case words (German and English) that name a course. */
const COURSE_SYNONYMS: Record<RecipeCourse, string[]> = {
  breakfast: ["breakfast", "brunch", "frühstück", "fruehstueck", "brotzeit"],
  starter: [
    "starter",
    "starters",
    "appetizer",
    "appetizers",
    "appetiser",
    "vorspeise",
    "vorspeisen",
    "antipasti",
    "tapas",
    "fingerfood",
    "finger food",
  ],
  soup: ["soup", "soups", "suppe", "suppen", "eintopf", "eintöpfe", "stew", "stews"],
  salad: ["salad", "salads", "salat", "salate"],
  main: [
    "main",
    "mains",
    "main course",
    "main courses",
    "main dish",
    "main dishes",
    "dinner",
    "lunch",
    "hauptgericht",
    "hauptgerichte",
    "hauptspeise",
    "hauptspeisen",
    "mittagessen",
    "abendessen",
  ],
  side: ["side", "sides", "side dish", "side dishes", "beilage", "beilagen"],
  dessert: ["dessert", "desserts", "nachtisch", "nachspeise", "nachspeisen", "süßspeise", "süßspeisen"],
  baking: [
    "baking",
    "bake",
    "baked goods",
    "backen",
    "gebäck",
    "kuchen",
    "torte",
    "torten",
    "cake",
    "cakes",
    "bread",
    "brot",
    "brötchen",
    "cookies",
    "kekse",
    "plätzchen",
  ],
  snack: ["snack", "snacks", "zwischenmahlzeit", "imbiss"],
  drink: ["drink", "drinks", "beverage", "beverages", "getränk", "getränke", "cocktail", "cocktails", "smoothie"],
  sauce: [
    "sauce",
    "sauces",
    "soße",
    "soßen",
    "sosse",
    "saucen",
    "dip",
    "dips",
    "dressing",
    "dressings",
    "basics",
    "grundrezept",
    "grundrezepte",
    "condiment",
    "condiments",
    "sauce & basics",
  ],
};

/** Lower-case words (German and English) that name a cuisine. */
const CUISINE_SYNONYMS: Record<RecipeCuisine, string[]> = {
  german: ["german", "deutsch", "deutsche", "deutsche küche", "germany", "deutschland", "bavarian", "bayerisch", "schwäbisch"],
  austrian: ["austrian", "österreichisch", "österreich", "austria"],
  italian: ["italian", "italienisch", "italienische", "italienische küche", "italy", "italien"],
  french: ["french", "französisch", "französische", "france", "frankreich"],
  spanish: ["spanish", "spanisch", "spanische", "spain", "spanien"],
  greek: ["greek", "griechisch", "griechische", "greece", "griechenland"],
  turkish: ["turkish", "türkisch", "türkische", "turkey", "türkei"],
  middleEastern: [
    "middle eastern",
    "middle-eastern",
    "orientalisch",
    "orientalische",
    "levantine",
    "lebanese",
    "libanesisch",
    "israeli",
    "israelisch",
    "persian",
    "persisch",
    "arabic",
    "arabisch",
  ],
  northAfrican: ["north african", "nordafrikanisch", "moroccan", "marokkanisch", "tunisian", "tunesisch", "algerian"],
  indian: ["indian", "indisch", "indische", "india", "indien"],
  chinese: ["chinese", "chinesisch", "chinesische", "china"],
  japanese: ["japanese", "japanisch", "japanische", "japan"],
  korean: ["korean", "koreanisch", "koreanische", "korea"],
  thai: ["thai", "thailändisch", "thailändische", "thailand"],
  vietnamese: ["vietnamese", "vietnamesisch", "vietnamesische", "vietnam"],
  mexican: ["mexican", "mexikanisch", "mexikanische", "mexico", "mexiko", "tex-mex", "tex mex"],
  latinAmerican: [
    "latin american",
    "lateinamerikanisch",
    "südamerikanisch",
    "south american",
    "peruvian",
    "peruanisch",
    "brazilian",
    "brasilianisch",
    "argentinian",
    "argentinisch",
  ],
  american: ["american", "amerikanisch", "amerikanische", "usa", "us"],
  british: ["british", "britisch", "english", "englisch", "irish", "irisch", "scottish", "uk"],
  scandinavian: [
    "scandinavian",
    "skandinavisch",
    "nordic",
    "nordisch",
    "swedish",
    "schwedisch",
    "danish",
    "dänisch",
    "norwegian",
    "norwegisch",
    "finnish",
    "finnisch",
  ],
  easternEuropean: [
    "eastern european",
    "osteuropäisch",
    "polish",
    "polnisch",
    "russian",
    "russisch",
    "ukrainian",
    "ukrainisch",
    "hungarian",
    "ungarisch",
    "czech",
    "tschechisch",
  ],
  mediterranean: ["mediterranean", "mediterran", "mediterrane", "mittelmeer", "mittelmeerküche"],
  other: ["other", "andere", "sonstige", "international", "fusion"],
};

function foldKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .replace(/\s+(küche|cuisine|food|recipes?|rezepte?)$/u, "")
    .replace(/\s+/g, " ")
    .trim();
}

function lookup<Value extends string>(
  values: readonly Value[],
  synonyms: Record<Value, string[]>,
  labels: Record<Value, string>,
): Map<string, Value> {
  const map = new Map<string, Value>();

  for (const value of values) {
    for (const word of [value, labels[value], ...synonyms[value]]) {
      map.set(foldKey(word), value);
    }
  }

  return map;
}

const COURSE_LOOKUP = lookup(RECIPE_COURSES, COURSE_SYNONYMS, COURSE_LABELS);
const CUISINE_LOOKUP = lookup(RECIPE_CUISINES, CUISINE_SYNONYMS, CUISINE_LABELS);

function presetFrom<Value extends string>(
  table: Map<string, Value>,
  input: unknown,
): Value | null {
  const texts = Array.isArray(input) ? input : [input];

  for (const text of texts) {
    if (typeof text !== "string" || !text.trim()) {
      continue;
    }

    const key = foldKey(text);
    const exact = table.get(key);

    if (exact) {
      return exact;
    }

    // "Hauptgericht, Pasta" or "Italian / Mediterranean": first part that matches.
    for (const part of key.split(/\s*[,;|&]\s*|\s+und\s+|\s+and\s+/)) {
      const match = table.get(part.trim());

      if (match) {
        return match;
      }
    }
  }

  return null;
}

/** Maps a preset value, label, or synonym (or the first of a list) to a course. */
export function courseFromText(input: unknown): RecipeCourse | null {
  return presetFrom(COURSE_LOOKUP, input);
}

/** Maps a preset value, label, or synonym (or the first of a list) to a cuisine. */
export function cuisineFromText(input: unknown): RecipeCuisine | null {
  return presetFrom(CUISINE_LOOKUP, input);
}

/**
 * The Occasion of a Recipe: when it suits the Household's week. The model
 * infers it at Capture; a Household member may change it.
 */
export const RECIPE_OCCASIONS = ["weekday", "weekend", "dinnerParty"] as const;
export type RecipeOccasion = (typeof RECIPE_OCCASIONS)[number];

export const OCCASION_LABELS: Record<RecipeOccasion, string> = {
  weekday: "Weekday",
  weekend: "Weekend",
  dinnerParty: "Dinner party",
};

/** What each Occasion means; the model prompt and the form read these. */
export const OCCASION_DESCRIPTIONS: Record<RecipeOccasion, string> = {
  weekday: "quick and easy, for when time is short",
  weekend: "takes time, for example a four-hour stew",
  dinnerParty: "menu-worthy, for guests",
};

const OCCASION_SYNONYMS: Record<RecipeOccasion, string[]> = {
  weekday: ["weekday", "weeknight", "everyday", "alltag", "feierabend", "unter der woche", "schnell"],
  weekend: ["weekend", "wochenende", "sunday", "sonntag", "slow", "slow cooking"],
  dinnerParty: ["dinner party", "dinnerparty", "guests", "gäste", "festlich", "festive", "party", "menü", "menu"],
};

const OCCASION_LOOKUP = lookup(RECIPE_OCCASIONS, OCCASION_SYNONYMS, OCCASION_LABELS);

/** Maps a preset value, label, or synonym to an Occasion. */
export function occasionFromText(input: unknown): RecipeOccasion | null {
  return presetFrom(OCCASION_LOOKUP, input);
}

export function occasionLabel(value: string | null | undefined): string | null {
  return value && value in OCCASION_LABELS ? OCCASION_LABELS[value as RecipeOccasion] : null;
}

export function courseLabel(value: string | null | undefined): string | null {
  return value && value in COURSE_LABELS ? COURSE_LABELS[value as RecipeCourse] : null;
}

export function cuisineLabel(value: string | null | undefined): string | null {
  return value && value in CUISINE_LABELS ? CUISINE_LABELS[value as RecipeCuisine] : null;
}

/** Free tags: short, lower-case, unique; the model suggests at most this many. */
export const MAX_SUGGESTED_TAGS = 5;

/**
 * Dish types: a small grouping derived from the catalog Ingredients a Recipe
 * maps to, for one-tap filters such as "Pasta". Nothing is stored; the
 * Recipe library reads the mapped Ingredient keys.
 */
export const DISH_TYPES = ["pasta", "noodles", "rice"] as const;
export type DishType = (typeof DISH_TYPES)[number];

export const DISH_TYPE_LABELS: Record<DishType, string> = {
  pasta: "Pasta",
  noodles: "Noodles",
  rice: "Rice",
};

/** Catalog Ingredient keys that make a Recipe a dish of that type. */
const DISH_TYPE_INGREDIENT_KEYS: Record<DishType, readonly string[]> = {
  pasta: ["pasta", "spaghetti", "penne", "tagliatelle", "lasagne-sheets"],
  noodles: ["rice-noodles", "noodles", "glass-noodles", "udon", "soba"],
  rice: ["rice", "basmati-rice"],
};

/** The dish types a Recipe has, given its mapped catalog Ingredient keys. */
export function dishTypesFromIngredientKeys(keys: readonly string[]): DishType[] {
  return DISH_TYPES.filter((type) =>
    DISH_TYPE_INGREDIENT_KEYS[type].some((key) => keys.includes(key)),
  );
}

/** Ingredient categories that count as a Recipe's "main" Ingredient. */
export const MAIN_INGREDIENT_CATEGORIES: readonly string[] = ["meat", "fish", "legume"];

/**
 * Cuisine groups for quick filters. A group selects all its member
 * cuisines in the same filter state the filter sheet uses.
 */
export const CUISINE_GROUPS: readonly {
  value: string;
  label: string;
  members: readonly RecipeCuisine[];
}[] = [
  {
    value: "asian",
    label: "Asian",
    members: ["chinese", "japanese", "korean", "thai", "vietnamese", "indian"],
  },
];
