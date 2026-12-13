import type { Metadata } from "next";

import { QuickPicksApp } from "@/components/quick-picks-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("picks");
  return { title: t("title") };
}

export default function QuickPicksPage() {
  return <QuickPicksApp />;
}
