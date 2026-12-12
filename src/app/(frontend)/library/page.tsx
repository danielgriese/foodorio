import type { Metadata } from "next";
import { Suspense } from "react";

import { RecipeLibraryApp } from "@/components/recipe-library-app";

export const metadata: Metadata = { title: "Recipe library" };

export default function LibraryPage() {
  return (
    <Suspense>
      <RecipeLibraryApp />
    </Suspense>
  );
}
