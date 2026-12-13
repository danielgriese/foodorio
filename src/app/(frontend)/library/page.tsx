import type { Metadata } from "next";
import { Suspense } from "react";

import { RecipeLibraryApp } from "@/components/recipe-library-app";
import { isModelConfigured } from "@/extraction/models";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("library");
  return { title: t("title") };
}

export default function LibraryPage() {
  return (
    <Suspense>
      <RecipeLibraryApp voiceFilter={isModelConfigured()} />
    </Suspense>
  );
}
