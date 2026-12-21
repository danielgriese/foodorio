"use client";

// PROTOTYPE: throwaway route for ticket #75 "Sketch the Wine collection
// screens". Three structurally different variants of the Wine area,
// switchable by `?variant=A|B|C`. All data is in memory (no GraphQL, no
// database). Lives on branch prototype/wine-screens only; never merge.

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { PrototypeSwitcher } from "@/components/prototype-switcher";
import { WineStoreProvider } from "@/components/prototype-wine/store";
import { VariantA } from "@/components/prototype-wine/variant-a";
import { VariantB } from "@/components/prototype-wine/variant-b";
import { VariantC } from "@/components/prototype-wine/variant-c";

const VARIANTS = [
  { key: "A", name: "List Cellar + sheet" },
  { key: "B", name: "Label wall + full page" },
  { key: "C", name: "Wine home + timeline" },
];

function WinePrototype() {
  const searchParams = useSearchParams();
  const variant = searchParams.get("variant")?.toUpperCase() ?? "A";

  return (
    <WineStoreProvider>
      {variant === "B" ? <VariantB /> : variant === "C" ? <VariantC /> : <VariantA />}
      <PrototypeSwitcher variants={VARIANTS} current={variant} />
    </WineStoreProvider>
  );
}

export default function WinePrototypePage() {
  return (
    <Suspense>
      <WinePrototype />
    </Suspense>
  );
}
