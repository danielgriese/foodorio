"use client";

import { useTranslation } from "react-i18next";

import { BackLink, PageBody, PageHeader } from "./page-layout";
import { ShortcutSetupGuide } from "./shortcut-setup-guide";

/**
 * /household/share-setup: the Shortcut setup steps on their own page, easy
 * to read on the phone while switching to the Shortcuts app. The share token
 * itself is created and copied on the Household screen.
 */
export function ShareSetupApp() {
  const { t } = useTranslation("shortcut");

  return (
    <>
      <PageHeader title={t("page.title")} eyebrow={t("page.eyebrow")} />
      <PageBody className="max-w-2xl gap-4 pt-2 pb-12 lg:mx-0">
        <BackLink href="/household">{t("page.back")}</BackLink>
        <p className="rounded-2xl bg-secondary p-4 text-secondary-foreground">
          {t("page.intro")}
        </p>
        <ShortcutSetupGuide />
      </PageBody>
    </>
  );
}
