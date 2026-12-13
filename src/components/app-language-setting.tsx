"use client";

import { LanguagesIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Spinner } from "@/components/ui/spinner";
import type { AppLanguage } from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { cn } from "@/lib/utils";

import { useMe, useSetMyLanguage } from "./app-data";

const OPTIONS = [
  { value: "DE", label: "languageSetting.german" },
  { value: "EN", label: "languageSetting.english" },
] as const satisfies readonly { value: AppLanguage; label: string }[];

/**
 * The member's own app language: the interface shows in it, and Recipes in
 * another language offer a translation into it. It does not depend on the
 * phone's language.
 */
export function AppLanguageSetting() {
  const { t } = useTranslation("recipe");
  const { errorMessage } = useServerMessage();
  const { data } = useMe();
  const setLanguage = useSetMyLanguage();
  const stored = data?.meProductAccess?.user?.membership?.language;
  const current: AppLanguage | undefined = setLanguage.isPending
    ? setLanguage.variables
    : stored
      ? (stored.toUpperCase() as AppLanguage)
      : data
        ? "DE"
        : undefined;
  const error = errorMessage(setLanguage.error);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="app-language-title">
      <h2 id="app-language-title" className="font-heading text-xl font-semibold">
        {t("languageSetting.title")}
      </h2>
      <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-card">
        <div className="flex items-start gap-3 text-sm text-muted-foreground">
          <LanguagesIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <p>{t("languageSetting.text")}</p>
        </div>
        <div
          role="radiogroup"
          aria-labelledby="app-language-title"
          className="flex w-full gap-1 rounded-full bg-secondary p-1 sm:w-fit"
        >
          {OPTIONS.map((option) => {
            const checked = current === option.value;

            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={checked}
                disabled={!data || setLanguage.isPending}
                onClick={() => {
                  if (!checked) setLanguage.mutate(option.value);
                }}
                className={cn(
                  "flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors sm:flex-none",
                  checked
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {checked && setLanguage.isPending ? <Spinner /> : null}
                {t(option.label)}
              </button>
            );
          })}
        </div>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
