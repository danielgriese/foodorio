import type { Metadata } from "next";
import { Suspense } from "react";

import { WineListApp } from "@/components/wine/wine-list-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("wine");
  return { title: t("cellar.title") };
}

export default function CellarPage() {
  return (
    <Suspense>
      <WineListApp list="cellar" />
    </Suspense>
  );
}
