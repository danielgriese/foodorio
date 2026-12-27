import type { Metadata } from "next";
import { Suspense } from "react";

import { WineShopsApp } from "@/components/wine/wine-shops-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("wine");
  return { title: t("shops.title") };
}

export default function WineShopsPage() {
  return (
    <Suspense>
      <WineShopsApp />
    </Suspense>
  );
}
