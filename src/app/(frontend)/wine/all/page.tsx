import type { Metadata } from "next";
import { Suspense } from "react";

import { WineListApp } from "@/components/wine/wine-list-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("wine");
  return { title: t("all.title") };
}

export default function AllWinesPage() {
  return (
    <Suspense>
      <WineListApp list="all" />
    </Suspense>
  );
}
