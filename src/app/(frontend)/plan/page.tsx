import type { Metadata } from "next";
import { Suspense } from "react";

import { MealPlanApp } from "@/components/meal-plan-app";

export const metadata: Metadata = { title: "Meal plan" };

export default function MealPlanPage() {
  return (
    <Suspense>
      <MealPlanApp />
    </Suspense>
  );
}
