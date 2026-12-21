// PROTOTYPE: hard-coded in-memory Wine collection for the Wine screens
// prototype (ticket #75). No GraphQL, no database. Wipe with the prototype.

export type WineStyle = "red" | "white" | "rosé" | "sparkling" | "sweet" | "fortified" | "orange";
export type WineJudgment = "Unrated" | "Not for us" | "Good" | "Favorite";
export const JUDGMENTS: WineJudgment[] = ["Unrated", "Not for us", "Good", "Favorite"];

export type EstimateField = "style" | "grapes" | "region" | "appellation" | "country";

export type WineGrape = {
  /** The name as written on the label or in the lookup. */
  written: string;
  /** The canonical Grape, when the Grape catalog maps it. */
  grape?: string;
  share?: number;
};

export type LabelArt = {
  paper: string;
  ink: string;
  accent: string;
  motif: "band" | "frame" | "block" | "crest" | "stripe";
};

export type Wine = {
  id: string;
  producer: string;
  name?: string;
  style: WineStyle;
  grapes: WineGrape[];
  region?: string;
  appellation?: string;
  country: string;
  estimates: EstimateField[];
  judgment: WineJudgment;
  label: LabelArt;
  hasBackLabel?: boolean;
  addedOn: string;
};

export type Shop = { id: string; name: string; url?: string };

export type WinePurchase = {
  id: string;
  wineId: string;
  count: number;
  vintage?: number;
  shopId?: string;
  price?: number;
  date: string;
};

export type Bottle = {
  id: string;
  wineId: string;
  purchaseId: string;
  vintage?: number;
  takenOutOn?: string;
};

export type WineNote = {
  id: string;
  wineId: string;
  member: string;
  text: string;
  vintage?: number;
  date: string;
  place?: string;
};

export const MEMBERS = ["Mia", "Jonas"];
export const ME = "Mia";
export const TODAY = "2026-12-21";

export const SHOPS: Shop[] = [
  { id: "alex", name: "Alex Wine Shop", url: "https://alexwineshop.example" },
  { id: "vivino", name: "Vivino", url: "https://www.vivino.com" },
  { id: "markt", name: "Weinhaus am Markt" },
];

export const WINES: Wine[] = [
  {
    id: "keller-vdf",
    producer: "Weingut Keller",
    name: "Von der Fels",
    style: "white",
    grapes: [{ written: "Riesling", grape: "Riesling" }],
    region: "Rheinhessen",
    country: "Germany",
    estimates: ["region"],
    judgment: "Favorite",
    label: { paper: "#f4efe4", ink: "#1f2a44", accent: "#b89b5e", motif: "frame" },
    hasBackLabel: true,
    addedOn: "2025-03-02",
  },
  {
    id: "zaehringer-sg",
    producer: "Weingut Zähringer",
    name: "Souvignier Gris",
    style: "white",
    grapes: [{ written: "Souvignier Gris" }],
    region: "Baden",
    country: "Germany",
    estimates: [],
    judgment: "Good",
    label: { paper: "#e7efe6", ink: "#23402c", accent: "#7fae7a", motif: "stripe" },
    addedOn: "2025-06-14",
  },
  {
    id: "tempier-rose",
    producer: "Domaine Tempier",
    name: "Bandol Rosé",
    style: "rosé",
    grapes: [
      { written: "Mourvèdre", grape: "Mourvèdre", share: 55 },
      { written: "Grenache", grape: "Grenache", share: 25 },
      { written: "Cinsault", grape: "Cinsault", share: 20 },
    ],
    region: "Provence",
    appellation: "Bandol AOC",
    country: "France",
    estimates: ["grapes"],
    judgment: "Favorite",
    label: { paper: "#f6e6df", ink: "#5a2a22", accent: "#d9a08f", motif: "crest" },
    addedOn: "2024-07-20",
  },
  {
    id: "cantemerle",
    producer: "Château Cantemerle",
    style: "red",
    grapes: [
      { written: "Cabernet Sauvignon", grape: "Cabernet Sauvignon", share: 60 },
      { written: "Merlot", grape: "Merlot", share: 30 },
      { written: "Cabernet Franc", grape: "Cabernet Franc", share: 5 },
      { written: "Petit Verdot", grape: "Petit Verdot", share: 5 },
    ],
    region: "Bordeaux",
    appellation: "Haut-Médoc",
    country: "France",
    estimates: ["grapes", "region"],
    judgment: "Good",
    label: { paper: "#f3ede2", ink: "#4a1420", accent: "#a88a4a", motif: "frame" },
    hasBackLabel: true,
    addedOn: "2023-11-05",
  },
  {
    id: "vajra-albe",
    producer: "G.D. Vajra",
    name: "Albe",
    style: "red",
    grapes: [{ written: "Nebbiolo", grape: "Nebbiolo" }],
    region: "Piemonte",
    appellation: "Barolo DOCG",
    country: "Italy",
    estimates: ["region"],
    judgment: "Unrated",
    label: { paper: "#efe9f0", ink: "#2b2240", accent: "#8c7aa8", motif: "block" },
    addedOn: "2026-10-03",
  },
  {
    id: "terrenere-etna",
    producer: "Tenuta delle Terre Nere",
    name: "Etna Rosso",
    style: "red",
    grapes: [
      { written: "Nerello Mascalese", grape: "Nerello Mascalese", share: 95 },
      { written: "Nerello Cappuccio", grape: "Nerello Cappuccio", share: 5 },
    ],
    region: "Sicilia",
    appellation: "Etna DOC",
    country: "Italy",
    estimates: ["grapes"],
    judgment: "Good",
    label: { paper: "#1f1d1c", ink: "#f2ece2", accent: "#c4553a", motif: "band" },
    addedOn: "2025-02-11",
  },
  {
    id: "gravner-ribolla",
    producer: "Gravner",
    name: "Ribolla",
    style: "orange",
    grapes: [{ written: "Ribolla Gialla", grape: "Ribolla Gialla" }],
    region: "Friuli-Venezia Giulia",
    appellation: "Venezia Giulia IGT",
    country: "Italy",
    estimates: ["region", "appellation"],
    judgment: "Favorite",
    label: { paper: "#f5ecd6", ink: "#3b2a12", accent: "#d39b3a", motif: "stripe" },
    addedOn: "2026-09-27",
  },
  {
    id: "blauhang-dornfelder",
    producer: "Kellerei Blauhang",
    name: "Dornfelder lieblich",
    style: "red",
    grapes: [{ written: "Dornfelder", grape: "Dornfelder" }],
    region: "Pfalz",
    country: "Germany",
    estimates: ["region"],
    judgment: "Not for us",
    label: { paper: "#e9eef5", ink: "#24324d", accent: "#6d87b5", motif: "band" },
    addedOn: "2026-04-18",
  },
  {
    id: "billecart-brut",
    producer: "Billecart-Salmon",
    name: "Brut Réserve",
    style: "sparkling",
    grapes: [
      { written: "Pinot Meunier", grape: "Meunier", share: 40 },
      { written: "Chardonnay", grape: "Chardonnay", share: 30 },
      { written: "Pinot Noir", grape: "Pinot Noir", share: 30 },
    ],
    region: "Champagne",
    appellation: "Champagne AOC",
    country: "France",
    estimates: ["grapes"],
    judgment: "Good",
    label: { paper: "#fbf6ea", ink: "#1b1b1b", accent: "#c9a55c", motif: "crest" },
    addedOn: "2024-12-20",
  },
  {
    id: "huet-lemont",
    producer: "Domaine Huet",
    name: "Le Mont Demi-Sec",
    style: "sweet",
    grapes: [{ written: "Chenin Blanc", grape: "Chenin Blanc" }],
    region: "Loire",
    appellation: "Vouvray AOC",
    country: "France",
    estimates: ["grapes"],
    judgment: "Unrated",
    label: { paper: "#fbf3dc", ink: "#4b3a10", accent: "#e0b84a", motif: "frame" },
    addedOn: "2026-01-08",
  },
  {
    id: "becker-spaetburgunder",
    producer: "Weingut Friedrich Becker",
    name: "Spätburgunder Kalkgestein",
    style: "red",
    grapes: [{ written: "Spätburgunder", grape: "Pinot Noir" }],
    region: "Pfalz",
    country: "Germany",
    estimates: [],
    judgment: "Good",
    label: { paper: "#f1ece6", ink: "#5b1d1d", accent: "#9b5b4b", motif: "block" },
    addedOn: "2025-09-30",
  },
  {
    id: "terlano-novadomus",
    producer: "Cantina Terlano",
    name: "Nova Domus Riserva",
    style: "white",
    grapes: [
      { written: "Pinot Bianco", grape: "Pinot Blanc", share: 60 },
      { written: "Chardonnay", grape: "Chardonnay", share: 30 },
      { written: "Sauvignon Blanc", grape: "Sauvignon Blanc", share: 10 },
    ],
    region: "Alto Adige",
    appellation: "Alto Adige DOC",
    country: "Italy",
    estimates: ["grapes", "appellation"],
    judgment: "Unrated",
    label: { paper: "#eef1ec", ink: "#22312a", accent: "#9fb39a", motif: "crest" },
    addedOn: "2026-12-02",
  },
];

export const PURCHASES: WinePurchase[] = [
  { id: "p1", wineId: "keller-vdf", count: 3, vintage: 2021, shopId: "alex", price: 38, date: "2024-05-10" },
  { id: "p2", wineId: "keller-vdf", count: 2, vintage: 2022, shopId: "alex", price: 41, date: "2025-04-22" },
  { id: "p3", wineId: "zaehringer-sg", count: 6, vintage: 2023, shopId: "alex", price: 14.5, date: "2025-06-14" },
  { id: "p4", wineId: "tempier-rose", count: 3, vintage: 2023, shopId: "markt", price: 34, date: "2026-06-02" },
  { id: "p5", wineId: "tempier-rose", count: 2, vintage: 2022, shopId: "markt", price: 32, date: "2024-07-20" },
  { id: "p6", wineId: "cantemerle", count: 2, vintage: 2016, shopId: "vivino", price: 29, date: "2023-11-05" },
  { id: "p7", wineId: "cantemerle", count: 3, vintage: 2018, shopId: "vivino", price: 31, date: "2024-03-14" },
  { id: "p8", wineId: "cantemerle", count: 1, vintage: 2019, shopId: "alex", price: 33, date: "2025-12-01" },
  { id: "p9", wineId: "vajra-albe", count: 2, vintage: 2019, shopId: "alex", price: 39, date: "2026-10-03" },
  { id: "p10", wineId: "terrenere-etna", count: 3, vintage: 2021, shopId: "vivino", price: 21, date: "2025-02-11" },
  { id: "p11", wineId: "blauhang-dornfelder", count: 2, vintage: 2022, shopId: "markt", price: 7.9, date: "2026-04-18" },
  { id: "p12", wineId: "billecart-brut", count: 2, shopId: "markt", price: 49, date: "2024-12-20" },
  { id: "p13", wineId: "huet-lemont", count: 1, vintage: 2018, shopId: "vivino", price: 36, date: "2026-01-08" },
  { id: "p14", wineId: "becker-spaetburgunder", count: 2, vintage: 2020, shopId: "alex", price: 24, date: "2025-09-30" },
  { id: "p15", wineId: "becker-spaetburgunder", count: 1, vintage: 2021, shopId: "alex", price: 25, date: "2026-03-12" },
  // A gift: no Shop, no price.
  { id: "p16", wineId: "terlano-novadomus", count: 1, vintage: 2020, date: "2026-12-02" },
];

/** How many Bottles of each purchase are already taken out, and when. */
const TAKEN_OUT: Record<string, string[]> = {
  p1: ["2024-08-03"],
  p3: ["2025-07-01", "2025-07-19", "2025-08-08", "2025-09-12", "2025-10-02", "2025-12-24"],
  p5: ["2024-08-15", "2025-05-30"],
  p6: ["2024-12-24"],
  p7: ["2025-04-05"],
  p10: ["2025-03-01", "2025-05-17", "2025-11-08"],
  p11: ["2026-05-02"],
  p14: ["2026-02-14"],
};

export const BOTTLES: Bottle[] = PURCHASES.flatMap((purchase) => {
  const out = TAKEN_OUT[purchase.id] ?? [];
  return Array.from({ length: purchase.count }, (_, i) => ({
    id: `${purchase.id}-b${i + 1}`,
    wineId: purchase.wineId,
    purchaseId: purchase.id,
    vintage: purchase.vintage,
    takenOutOn: out[i],
  }));
});

export const NOTES: WineNote[] = [
  { id: "n1", wineId: "keller-vdf", member: "Jonas", text: "Electric acidity, stone fruit. Opened too young, still great.", vintage: 2021, date: "2024-08-03", place: "Home" },
  { id: "n2", wineId: "zaehringer-sg", member: "Mia", text: "A PIWI that tastes like a serious Pinot Gris. Perfect with asparagus.", vintage: 2023, date: "2025-07-01" },
  { id: "n3", wineId: "zaehringer-sg", member: "Jonas", text: "Summer house wine. Get a case again.", vintage: 2023, date: "2025-12-24" },
  { id: "n4", wineId: "tempier-rose", member: "Mia", text: "Herbs, salt, peach. The rosé we judge all others by.", vintage: 2022, date: "2024-08-15", place: "Balcony" },
  { id: "n5", wineId: "cantemerle", member: "Jonas", text: "2016 needs another two years. Firm tannins.", vintage: 2016, date: "2024-12-24" },
  { id: "n6", wineId: "terrenere-etna", member: "Mia", text: "Light, smoky, a red for fish.", vintage: 2021, date: "2025-05-17" },
  { id: "n7", wineId: "gravner-ribolla", member: "Jonas", text: "Amber, tannic, like tea and dried apricot. Unforgettable.", vintage: 2014, date: "2026-09-27", place: "Trattoria da Enzo, Munich" },
  { id: "n8", wineId: "gravner-ribolla", member: "Mia", text: "Ask Alex if he can order it.", date: "2026-09-28" },
  { id: "n9", wineId: "blauhang-dornfelder", member: "Mia", text: "Far too sweet for us. Never again.", vintage: 2022, date: "2026-05-02" },
  { id: "n10", wineId: "becker-spaetburgunder", member: "Jonas", text: "Cherry and chalk. Good value.", vintage: 2020, date: "2026-02-14" },
];

// ---------- helpers ----------

export function wineTitle(wine: Pick<Wine, "producer" | "name">): string {
  return wine.name ? `${wine.producer} ${wine.name}` : wine.producer;
}

export function formatPrice(price?: number): string | undefined {
  if (price === undefined) return undefined;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(price);
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function vivinoUrl(wine: Wine): string {
  return `https://www.vivino.com/search/wines?q=${encodeURIComponent(wineTitle(wine))}`;
}

export function wineSearcherUrl(wine: Wine): string {
  return `https://www.wine-searcher.com/find/${encodeURIComponent(
    wineTitle(wine).toLowerCase().replace(/\s+/g, "+"),
  ).replace(/%2B/g, "+")}`;
}

export function grapeLine(wine: Wine): string {
  return wine.grapes
    .map((g) => (g.share !== undefined ? `${g.written} ${g.share}%` : g.written))
    .join(", ");
}

export const STYLE_DOT: Record<WineStyle, string> = {
  red: "#7a1f2b",
  white: "#e6d58a",
  "rosé": "#e7a39a",
  sparkling: "#efe3b0",
  sweet: "#d9a63a",
  fortified: "#5a2418",
  orange: "#d98a3a",
};
