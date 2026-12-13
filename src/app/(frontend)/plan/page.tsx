import type { Metadata } from "next";
import { Suspense } from "react";

import { MealPlanApp } from "@/components/meal-plan-app";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("plan");
  return { title: t("title") };
}

export default function MealPlanPage() {
  return (
    <Suspense>
      <MealPlanApp />
    </Suspense>
  );
}
