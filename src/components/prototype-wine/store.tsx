"use client";

// PROTOTYPE: in-memory state for the Wine screens prototype. Every change
// lives in React state only and is gone on reload.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

import {
  BOTTLES,
  NOTES,
  PURCHASES,
  SHOPS,
  TODAY,
  WINES,
  type Bottle,
  type Shop,
  type Wine,
  type WineJudgment,
  type WineNote,
  type WinePurchase,
} from "./data";

export type VintageCount = { vintage?: number; count: number };

export type PurchaseInput = {
  wineId: string;
  count: number;
  vintage?: number;
  shopId?: string;
  newShopName?: string;
  price?: number;
  date: string;
};

/** What the shared overlays (sheets, toast) show right now. */
export type Overlay =
  | { kind: "none" }
  | { kind: "pickVintage"; wineId: string }
  | { kind: "howWasIt"; wineId: string; vintage?: number }
  | { kind: "addBottles"; wineId: string }
  | { kind: "merge"; wineId: string }
  | { kind: "capture" };

export type Toast = { id: number; text: string; undo?: () => void };

type Store = {
  wines: Wine[];
  shops: Shop[];
  purchases: WinePurchase[];
  bottles: Bottle[];
  notes: WineNote[];
  wine: (id: string) => Wine | undefined;
  cellarCount: (wineId: string) => number;
  cellarVintages: (wineId: string) => VintageCount[];
  totalBottles: number;
  purchasesOf: (wineId: string) => WinePurchase[];
  notesOf: (wineId: string) => WineNote[];
  takenOutOf: (wineId: string) => Bottle[];
  lastPurchase: (wineId: string) => WinePurchase | undefined;
  shop: (id?: string) => Shop | undefined;
  buyAgain: Wine[];
  shopWines: (shopId: string) => Wine[];
  /** Starts the take-out flow: picks the vintage first when the Cellar holds several. */
  startTakeOut: (wineId: string) => void;
  takeOut: (wineId: string, vintage: number | undefined) => void;
  setJudgment: (wineId: string, judgment: WineJudgment) => void;
  addNote: (note: Omit<WineNote, "id">) => void;
  addPurchase: (input: PurchaseInput) => void;
  addWine: (wine: Wine) => void;
  merge: (fromId: string, intoId: string) => void;
  overlay: Overlay;
  setOverlay: (overlay: Overlay) => void;
  toast?: Toast;
  showToast: (text: string, undo?: () => void) => void;
  dismissToast: () => void;
  /** A variant registers how it opens a Wine, for after a Capture or a merge. */
  registerOpenWine: (open: (wineId: string) => void) => () => void;
  openWine: (wineId: string) => void;
};

const WineStoreContext = createContext<Store | null>(null);

export function useWineStore(): Store {
  const store = useContext(WineStoreContext);
  if (!store) throw new Error("useWineStore outside WineStoreProvider");
  return store;
}

let seq = 100;
const nextId = (prefix: string) => `${prefix}${seq++}`;

export function WineStoreProvider({ children }: { children: React.ReactNode }) {
  const [wines, setWines] = useState(WINES);
  const [shops, setShops] = useState(SHOPS);
  const [purchases, setPurchases] = useState(PURCHASES);
  const [bottles, setBottles] = useState(BOTTLES);
  const [notes, setNotes] = useState(NOTES);
  const [overlay, setOverlay] = useState<Overlay>({ kind: "none" });
  const [toast, setToast] = useState<Toast>();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onOpenWine = useRef<((wineId: string) => void) | null>(null);
  const registerOpenWine = useCallback((open: (wineId: string) => void) => {
    onOpenWine.current = open;
    return () => {
      if (onOpenWine.current === open) onOpenWine.current = null;
    };
  }, []);
  const openWine = useCallback((wineId: string) => onOpenWine.current?.(wineId), []);

  const dismissToast = useCallback(() => setToast(undefined), []);
  const showToast = useCallback((text: string, undo?: () => void) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, undo });
    toastTimer.current = setTimeout(() => setToast(undefined), 6000);
  }, []);

  const derived = useMemo(() => {
    const inCellar = bottles.filter((b) => !b.takenOutOn);
    const cellarCount = (wineId: string) => inCellar.filter((b) => b.wineId === wineId).length;
    const cellarVintages = (wineId: string): VintageCount[] => {
      const map = new Map<number | undefined, number>();
      for (const b of inCellar) {
        if (b.wineId === wineId) map.set(b.vintage, (map.get(b.vintage) ?? 0) + 1);
      }
      return [...map.entries()]
        .map(([vintage, count]) => ({ vintage, count }))
        .sort((a, b) => (a.vintage ?? 0) - (b.vintage ?? 0));
    };
    const purchasesOf = (wineId: string) =>
      purchases.filter((p) => p.wineId === wineId).sort((a, b) => b.date.localeCompare(a.date));
    const lastPurchase = (wineId: string) => purchasesOf(wineId).find((p) => p.shopId);
    const liked = (w: Wine) => w.judgment === "Good" || w.judgment === "Favorite";
    const buyAgain = wines.filter((w) => liked(w) && cellarCount(w.id) === 0);
    const shopWines = (shopId: string) =>
      wines
        .filter((w) => liked(w) && purchases.some((p) => p.wineId === w.id && p.shopId === shopId))
        .sort((a, b) => Number(cellarCount(a.id) > 0) - Number(cellarCount(b.id) > 0));

    return {
      cellarCount,
      cellarVintages,
      totalBottles: inCellar.length,
      purchasesOf,
      lastPurchase,
      buyAgain,
      shopWines,
      notesOf: (wineId: string) =>
        notes.filter((n) => n.wineId === wineId).sort((a, b) => b.date.localeCompare(a.date)),
      takenOutOf: (wineId: string) =>
        bottles
          .filter((b) => b.wineId === wineId && b.takenOutOn)
          .sort((a, b) => (b.takenOutOn ?? "").localeCompare(a.takenOutOn ?? "")),
    };
  }, [bottles, notes, purchases, wines]);

  const takeOut = useCallback(
    (wineId: string, vintage: number | undefined) => {
      const bottle = bottles.find((b) => b.wineId === wineId && !b.takenOutOn && b.vintage === vintage);
      if (!bottle) return;
      setBottles((all) => all.map((b) => (b.id === bottle.id ? { ...b, takenOutOn: TODAY } : b)));
      const wine = wines.find((w) => w.id === wineId);
      showToast(`Bottle taken out${vintage ? ` · ${vintage}` : ""} · ${wine?.producer ?? ""}`, () => {
        setBottles((all) => all.map((b) => (b.id === bottle.id ? { ...b, takenOutOn: undefined } : b)));
        setOverlay({ kind: "none" });
      });
      setOverlay({ kind: "howWasIt", wineId, vintage });
    },
    [bottles, showToast, wines],
  );

  const startTakeOut = useCallback(
    (wineId: string) => {
      const vintages = derived.cellarVintages(wineId);
      if (vintages.length === 0) return;
      if (vintages.length > 1) setOverlay({ kind: "pickVintage", wineId });
      else takeOut(wineId, vintages[0].vintage);
    },
    [derived, takeOut],
  );

  const store: Store = {
    wines,
    shops,
    purchases,
    bottles,
    notes,
    wine: (id) => wines.find((w) => w.id === id),
    shop: (id) => shops.find((s) => s.id === id),
    ...derived,
    startTakeOut,
    takeOut,
    setJudgment: (wineId, judgment) =>
      setWines((all) => all.map((w) => (w.id === wineId ? { ...w, judgment } : w))),
    addNote: (note) => setNotes((all) => [{ ...note, id: nextId("n") }, ...all]),
    addPurchase: (input) => {
      let shopId = input.shopId;
      if (!shopId && input.newShopName?.trim()) {
        shopId = nextId("shop");
        const created = { id: shopId, name: input.newShopName.trim() };
        setShops((all) => [...all, created]);
      }
      const purchase: WinePurchase = {
        id: nextId("p"),
        wineId: input.wineId,
        count: input.count,
        vintage: input.vintage,
        shopId,
        price: input.price,
        date: input.date,
      };
      setPurchases((all) => [...all, purchase]);
      setBottles((all) => [
        ...all,
        ...Array.from({ length: input.count }, (_, i) => ({
          id: `${purchase.id}-b${i + 1}`,
          wineId: input.wineId,
          purchaseId: purchase.id,
          vintage: input.vintage,
        })),
      ]);
    },
    addWine: (wine) => setWines((all) => [wine, ...all]),
    merge: (fromId, intoId) => {
      setPurchases((all) => all.map((p) => (p.wineId === fromId ? { ...p, wineId: intoId } : p)));
      setBottles((all) => all.map((b) => (b.wineId === fromId ? { ...b, wineId: intoId } : b)));
      setNotes((all) => all.map((n) => (n.wineId === fromId ? { ...n, wineId: intoId } : n)));
      setWines((all) => all.filter((w) => w.id !== fromId));
    },
    overlay,
    setOverlay,
    toast,
    showToast,
    dismissToast,
    registerOpenWine,
    openWine,
  };

  return <WineStoreContext.Provider value={store}>{children}</WineStoreContext.Provider>;
}
