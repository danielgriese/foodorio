import type { Metadata } from "next";

import { ShareSetupApp } from "@/components/share-setup-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("shortcut");
  return {
    title: t("page.metaTitle"),
    robots: { index: false, follow: false },
  };
}

export default function ShareSetupPage() {
  return <ShareSetupApp />;
}
