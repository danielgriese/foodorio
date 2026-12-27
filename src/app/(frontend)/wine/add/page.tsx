import type { Metadata } from "next";
import { Suspense } from "react";

import { WineCaptureApp } from "@/components/wine/wine-capture-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("wine");
  return { title: t("capture.title") };
}

export default function WineCapturePage() {
  return (
    <Suspense>
      <WineCaptureApp />
    </Suspense>
  );
}
