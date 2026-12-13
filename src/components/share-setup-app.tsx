"use client";

import { BackLink, PageBody, PageHeader } from "./page-layout";
import { ShortcutSetupGuide } from "./shortcut-setup-guide";

/**
 * /household/share-setup: the Shortcut setup steps on their own page, easy
 * to read on the phone while switching to the Shortcuts app. The share token
 * itself is created and copied on the Household screen.
 */
export function ShareSetupApp() {
  return (
    <>
      <PageHeader title="Share from iPhone" eyebrow="Setup" />
      <PageBody className="max-w-2xl gap-4 pt-2 pb-12 lg:mx-0">
        <BackLink href="/household">Household</BackLink>
        <p className="rounded-2xl bg-secondary p-4 text-secondary-foreground">
          First, create your share token in Household → Share from iPhone and copy it.
          Then follow these steps in the Shortcuts app.
        </p>
        <ShortcutSetupGuide />
      </PageBody>
    </>
  );
}
