import type { Metadata } from "next";
import { Suspense } from "react";

import { RecipeLibraryApp } from "@/components/recipe-library-app";
import { isModelConfigured } from "@/extraction/models";

export const metadata: Metadata = { title: "Recipe library" };

export default function LibraryPage() {
  return (
    <Suspense>
      <RecipeLibraryApp voiceFilter={isModelConfigured()} />
    </Suspense>
  );
}
