"use client";

import { BookOpenIcon, HouseIcon, UtensilsIcon } from "lucide-react";
import { useEffect, useState } from "react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const RECIPE_LIBRARY_QUERY = `
  query RecipeLibrary {
    meProductAccess {
      user {
        membership {
          id
          displayName
          household {
            id
          }
        }
      }
    }
    HouseholdMemberships(limit: 100, sort: "createdAt") {
      docs {
        id
        displayName
      }
    }
  }
`;

type RecipeLibraryData = {
  meProductAccess?: {
    user?: {
      membership?: {
        id: number | string;
        displayName: string;
        household: { id: number | string };
      };
    };
  };
  HouseholdMemberships?: {
    docs: Array<{ displayName: string; id: number | string }>;
  };
};

type ViewState =
  | { status: "loading" }
  | { message: string; status: "error" }
  | { data: RecipeLibraryData; status: "ready" };

export function RecipeLibraryApp() {
  const [view, setView] = useState<ViewState>({ status: "loading" });

  useEffect(() => {
    const abortController = new AbortController();

    void fetch("/api/graphql", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: RECIPE_LIBRARY_QUERY }),
      signal: abortController.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as {
          data?: RecipeLibraryData;
          errors?: Array<{ message: string }>;
        };

        if (!response.ok || result.errors || !result.data) {
          throw new Error(
            result.errors?.[0]?.message ?? "Unable to load the Recipe library.",
          );
        }

        setView({ data: result.data, status: "ready" });
      })
      .catch((error: unknown) => {
        if (!abortController.signal.aborted) {
          setView({
            message:
              error instanceof Error
                ? error.message
                : "Unable to load the Recipe library.",
            status: "error",
          });
        }
      });

    return () => abortController.abort();
  }, []);

  if (view.status === "loading") {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        aria-busy="true"
      >
        <p className="text-sm text-muted-foreground">Loading Recipe library…</p>
      </main>
    );
  }

  const membership =
    view.status === "ready"
      ? view.data.meProductAccess?.user?.membership
      : undefined;

  if (view.status === "error" || !membership) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <Empty className="max-w-md border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpenIcon />
            </EmptyMedia>
            <EmptyTitle>Member access needed</EmptyTitle>
            <EmptyDescription>
              {view.status === "error"
                ? view.message
                : "Open one of the access links created by the trial provisioning operation."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    );
  }

  const memberNames = view.data.HouseholdMemberships?.docs
    .map(({ displayName }) => displayName)
    .join(" and ");

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2 font-semibold">
            <UtensilsIcon aria-hidden="true" />
            <span>Foodorio</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span
              className="hidden items-center gap-1.5 text-muted-foreground sm:flex"
              data-household-id={membership.household.id}
              data-testid="active-household"
            >
              <HouseIcon aria-hidden="true" />
              Shared Household
            </span>
            <strong data-testid="active-membership">
              {membership.displayName}
            </strong>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-5 py-10 sm:px-8">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">Recipe library</p>
          <h1 className="text-3xl font-semibold tracking-tight">Try</h1>
          <p className="text-sm text-muted-foreground">
            Shared with {memberNames}.
          </p>
        </div>

        <Empty className="min-h-80 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpenIcon />
            </EmptyMedia>
            <EmptyTitle>No recipes to try yet</EmptyTitle>
            <EmptyDescription>
              Recipes your Household wants to cook will appear here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    </div>
  );
}
