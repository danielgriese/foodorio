"use client";

import { HomeIcon, LockIcon } from "lucide-react";

import { useMe, useRecipeLibrarySearch } from "./app-data";
import { MemberAvatar } from "./app-shell";
import { BookmarkletInstall } from "./bookmarklet-install";
import { PageBody, PageHeader } from "./page-layout";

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

/** The Household and its members; read-only in the private release. */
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
        <section className="flex flex-col gap-3" aria-labelledby="members-title">
          <h2 id="members-title" className="font-heading text-xl font-semibold">
            Members
          </h2>
          <ul className="flex flex-col overflow-hidden rounded-2xl bg-card shadow-card">
            {members.map((member) => {
              const isCurrent = String(member.id) === String(current?.id);

              return (
                <li
                  key={member.id}
                  className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0"
                >
                  <MemberAvatar name={member.displayName} className="size-11 text-lg" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{member.displayName}</span>
                    <span className="text-sm text-muted-foreground">
                      Member since{" "}
                      {new Date(String(member.createdAt)).toLocaleDateString(undefined, {
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  {isCurrent ? (
                    <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
                      You
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <LockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Every member has the same say over the shared Recipe library, the
            Try queue, and Cookings. Recipes stay with the Household.
          </p>
        </section>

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

        <section className="flex flex-col gap-3" aria-labelledby="capture-help-title">
          <h2 id="capture-help-title" className="font-heading text-xl font-semibold">
            Capture from your browser
          </h2>
          <p className="text-sm text-muted-foreground">
            For sites that block Foodorio, or Cookidoo recipes you see only when
            signed in.
          </p>
          <BookmarkletInstall />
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
