import type { Metadata } from "next";

import { HouseholdApp } from "@/components/household-app";

export const metadata: Metadata = { title: "Household" };

export default function HouseholdPage() {
  return <HouseholdApp />;
}
