import type { Metadata } from "next";

import { QuickPicksApp } from "@/components/quick-picks-app";

export const metadata: Metadata = { title: "Quick picks" };

export default function QuickPicksPage() {
  return <QuickPicksApp />;
}
