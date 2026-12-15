/**
 * Dish photos for local test data. They are public Media files of the
 * production app (`/api/media/file/...`), so every local database, worktree
 * and design session shows the same pictures without uploading anything.
 *
 * Reuse these for any new seed or fixture that needs a Recipe image: pick
 * the key whose `shows` text matches the dish. Recipes reference them by
 * `imageUrl` only (no Media document), and the interface falls back to
 * `imageUrl` when a Recipe has no cached image.
 */
const BASE = "https://foodorio.vercel.app/api/media/file";

export const DEMO_IMAGES = {
  lemonMeringuePie: {
    url: `${BASE}/source-image-1797279123764-876x720.avif`,
    shows: "Lemon meringue pie, one slice cut out (landscape)",
  },
  lemonMeringuePieSmall: {
    url: `${BASE}/source-image-1797279123764-640x526.avif`,
    shows: "Same lemon meringue pie, smaller size (landscape)",
  },
  roastedSquash: {
    url: `${BASE}/source-image-1797279473888-640x1136.jpg`,
    shows: "Roasted squash halves with sage, pine nuts, yoghurt (portrait)",
  },
  tomatoSoup: {
    url: `${BASE}/source-image-1797260403339-640x526.avif`,
    shows: "Bowl of tomato soup with basil, bread on the side (landscape)",
  },
  chickenCreamyBeans: {
    url: `${BASE}/video-frame-1797279794699-640x1138.jpg`,
    shows: "Sliced pan-seared chicken on creamy beans, text overlay (video frame)",
  },
  chickenShawarmaBowl: {
    url: `${BASE}/source-image-1797247461344-640x1138.jpg`,
    shows: "Chicken shawarma on yellow rice with yoghurt and onions, text overlay (portrait)",
  },
  beefFilletJus: {
    url: `${BASE}/video-frame-1797234099677-640x1138.jpg`,
    shows: "Plated beef fillet, red wine jus poured over (video frame)",
  },
  mushroomRavioli: {
    url: `${BASE}/source-image-1797190941755-640x526.avif`,
    shows: "Ravioli with mushrooms and lamb's lettuce in a bowl (landscape)",
  },
  pumpkinGnocchetti: {
    url: `${BASE}/source-image-1797190403657-640x1138.jpg`,
    shows: "Two plates of orange gnocchetti with parmesan, outdoors (portrait)",
  },
  gnocchiMushrooms: {
    url: `${BASE}/video-frame-1797190744368-640x1138.jpg`,
    shows: "Gnocchi with mushrooms in brown butter, cheese grated over (video frame)",
  },
  koreanChickenWraps: {
    url: `${BASE}/source-image-1797167660538-361x640.jpg`,
    shows: "Korean BBQ chicken wrap held in hand, sauce bowl, text overlay (portrait)",
  },
  salmonRiceBowl: {
    url: `${BASE}/video-frame-1797190709732-640x1138.jpg`,
    shows: "Glazed salmon bites, rice, edamame, cucumber, avocado (video frame)",
  },
  sausageRagu: {
    url: `${BASE}/source-image-1797190056079-640x1138.jpg`,
    shows: "Rigatoni in sausage ragù with parmesan, text overlay (portrait)",
  },
  stickyBeefBowl: {
    url: `${BASE}/video-frame-1797190773427-640x1138.jpg`,
    shows: "Sticky beef on rice with spring onion, cucumber, lime (video frame)",
  },
  butterBastedChicken: {
    url: `${BASE}/source-image-1797190067986-640x1136.jpg`,
    shows: "Chicken breast basted in foaming butter with garlic, text overlay (portrait)",
  },
  coconutCurry: {
    url: `${BASE}/source-image-1797190091541-640x1136.jpg`,
    shows: "Close-up of a creamy brown coconut curry with tofu (portrait)",
  },
  fishBrownButter: {
    url: `${BASE}/source-image-1797190085540-640x1138.jpg`,
    shows: "White fish in brown butter with toasted pine nuts, spoon (portrait)",
  },
  pestoSpaghetti: {
    url: `${BASE}/video-frame-1797190128269-640x1138.jpg`,
    shows: "Plate of creamy green pesto spaghetti (video frame)",
  },
  gochujangNoodles: {
    url: `${BASE}/source-image-1797246681256-640x1138.jpg`,
    shows: "Red sauce noodles with crispy glazed chicken (portrait)",
  },
  burrataPaccheri: {
    url: `${BASE}/source-image-1797165785951-640x1136.jpg`,
    shows: "Paccheri in spicy tomato sauce with burrata and crumbs (portrait)",
  },
  sesameNoodles: {
    url: `${BASE}/video-frame-1797190848703-640x1138.jpg`,
    shows: "Bowl of sesame noodles topped with cucumber and spring onion (video frame)",
  },
  mushroomPappardelle: {
    url: `${BASE}/source-image-1797153894492-640x640.webp`,
    shows: "Pappardelle with mushrooms and chilli in a pan (square)",
  },
  orzoMeatballs: {
    url: `${BASE}/source-image-1797112476309-640x1136.jpg`,
    shows: "Orzo with spinach and chicken meatballs in a pan (portrait)",
  },
  crispyFishRice: {
    url: `${BASE}/source-image-1797110757858-640x640.webp`,
    shows: "Crispy-skin fish on rice with broccolini and spring onion (square)",
  },
  fondantPotatoes: {
    url: `${BASE}/source-image-1797110745985-640x1138.jpg`,
    shows: "Chef in a kitchen behind a tray of fondant potatoes (portrait)",
  },
  bakedPastaRicotta: {
    url: `${BASE}/source-image-1797101721148-640x1138.jpg`,
    shows: "Baked pasta shells in tomato sauce with ricotta and basil (portrait)",
  },
  sageCutlet: {
    url: `${BASE}/source-image-1797100872539-640x1136.jpg`,
    shows: "Cutlet with sage and golden sauce poured over, text overlay (portrait)",
  },
  cabbageRolls: {
    url: `${BASE}/source-image-1797099865563-640x1138.jpg`,
    shows: "Cabbage rolls frying in a pan, German text overlay (portrait)",
  },
  creamySpinachPasta: {
    url: `${BASE}/video-frame-1797191249764-640x1138.jpg`,
    shows: "Creamy pasta with spinach, mushrooms and shaved parmesan (video frame)",
  },
  halloumiPita: {
    url: `${BASE}/source-image-1797098245118-640x526.avif`,
    shows: "Grilled halloumi in a folded pita with salad (landscape)",
  },
} as const satisfies Record<string, { url: string; shows: string }>;

export type DemoImageKey = keyof typeof DEMO_IMAGES;

/** Every demo image URL, for code that needs any picture. */
export const DEMO_IMAGE_URLS: string[] = Object.values(DEMO_IMAGES).map(
  ({ url }) => url,
);
