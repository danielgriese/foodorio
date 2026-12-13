import type { Metadata } from "next";

import { HouseholdApp } from "@/components/household-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("household");
  return { title: t("title") };
}

export default function HouseholdPage() {
  return <HouseholdApp />;
}
