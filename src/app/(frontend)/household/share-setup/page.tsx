import type { Metadata } from "next";

import { ShareSetupApp } from "@/components/share-setup-app";

export const metadata: Metadata = {
  title: "Set up Share from iPhone",
  robots: { index: false, follow: false },
};

export default function ShareSetupPage() {
  return <ShareSetupApp />;
}
