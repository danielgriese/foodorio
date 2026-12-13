"use client";

import { HomeIcon } from "lucide-react";

import { useMe, useRecipeLibrarySearch } from "./app-data";
import { AppLanguageSetting } from "./app-language-setting";
import { BookmarkletInstall } from "./bookmarklet-install";
import { HouseholdMembers } from "./household-members";
import { PageBody, PageHeader } from "./page-layout";
import { ShareFromIphone } from "./share-from-iphone";

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl bg-card p-4 shadow-card">
      <span className="font-heading text-3xl font-semibold tabular-nums">
        {value ?? "–"}
      </span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

/** The Household screen: its members, the member's Recipe language, the Recipe library counts, Share from iPhone, and Capture help. */
export function HouseholdApp() {
  const { data } = useMe();
  const { data: library } = useRecipeLibrarySearch({ view: "ALL" }, { limit: 0 });
  const current = data?.meProductAccess?.user?.membership;
  const members = (data?.HouseholdMemberships?.docs ?? []).filter(
    (member) => !member.endedAt,
  );
  const views = new Map(
    library?.recipeLibrarySearch.facets.views.map((option) => [option.value, option.count]),
  );

  return (
    <>
      <PageHeader title="Household" />
      <PageBody className="max-w-3xl gap-8 pt-2 pb-10 lg:mx-0">
        <HouseholdMembers
          members={members}
          currentMembershipId={current?.id ?? undefined}
        />

        <AppLanguageSetting />

        <section className="flex flex-col gap-3" aria-labelledby="library-title">
          <h2 id="library-title" className="font-heading text-xl font-semibold">
            Your Recipe library
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Recipes" value={views.get("all")} />
            <Stat label="In the Try queue" value={views.get("try")} />
            <Stat label="Favorites" value={views.get("favorites")} />
            <Stat label="Cooked" value={views.get("cookedRecently")} />
          </div>
        </section>

        <ShareFromIphone />

        <section className="flex flex-col gap-3" aria-labelledby="capture-help-title">
          <h2 id="capture-help-title" className="font-heading text-xl font-semibold">
            Capture from your browser
          </h2>
          <BookmarkletInstall inline className="rounded-2xl bg-card p-4 shadow-card" />
        </section>

        <section className="flex items-start gap-3 rounded-2xl bg-secondary p-4 text-sm">
          <HomeIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <p className="text-secondary-foreground">
            Add Foodorio to your phone&apos;s home screen: open the browser&apos;s
            share or menu button and choose &quot;Add to Home Screen&quot;.
          </p>
        </section>
      </PageBody>
    </>
  );
}
