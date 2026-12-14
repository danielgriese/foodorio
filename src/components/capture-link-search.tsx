"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLinkIcon, GlobeIcon, SearchIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  type CaptureDraftDetailQuery,
  PickCaptureCandidateDocument,
  SearchCreatorWebsiteDocument,
} from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";

import { PENDING_CAPTURES_QUERY_KEY } from "./capture-drafts-data";
import { pasteLinkOnly } from "./link-input";

/**
 * Follow the link on the Capture review screen: what the search on the
 * creator's website found, the candidate pages to pick from ("Is one of
 * these the Recipe?"), and the website field when no page was found.
 */
type Draft = NonNullable<CaptureDraftDetailQuery["CaptureDraft"]>;

const TITLES = {
  found: "linkSearch.titles.found",
  paywalled: "linkSearch.titles.paywalled",
  gated: "linkSearch.titles.gated",
  blocked: "linkSearch.titles.blocked",
  notFound: "linkSearch.titles.notFound",
  noWebsite: "linkSearch.titles.noWebsite",
  candidates: "linkSearch.titles.candidates",
  failed: "linkSearch.titles.failed",
} as const;

function isKnownState(state: string): state is keyof typeof TITLES {
  return state in TITLES;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function CaptureLinkSearch({ draft }: { draft: Draft }) {
  const { t } = useTranslation("capture");
  const { errorMessage, message } = useServerMessage();
  const queryClient = useQueryClient();
  const search = draft.linkSearch;
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["capture-draft", draft.id] }),
      queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY }),
    ]);
  const pick = useMutation({
    mutationFn: (url: string) =>
      graphqlClient.request({
        document: PickCaptureCandidateDocument,
        variables: { draftId: draft.id, url },
      }),
    onSuccess: refresh,
  });
  const website = useMutation({
    mutationFn: (value: string) =>
      graphqlClient.request({
        document: SearchCreatorWebsiteDocument,
        variables: { draftId: draft.id, website: value },
      }),
    onSuccess: refresh,
  });

  if (!search?.state || !search.message) {
    return null;
  }

  const candidates = (search.candidates ?? []).flatMap((candidate) =>
    candidate.url ? [{ id: candidate.id, url: candidate.url, title: candidate.title }] : [],
  );
  const asksForWebsite =
    search.state === "noWebsite" || search.state === "notFound" || search.state === "candidates";
  const busy = pick.isPending || website.isPending;

  return (
    <section className="flex flex-col gap-3" data-testid="capture-link-search" data-state={search.state}>
      <Alert>
        <GlobeIcon />
        <AlertTitle>
          {t(isKnownState(search.state) ? TITLES[search.state] : "linkSearch.titles.fallback")}
        </AlertTitle>
        <AlertDescription>{message(search.message)}</AlertDescription>
      </Alert>

      {search.state === "candidates" && candidates.length > 0 ? (
        <ul className="flex flex-col gap-2" data-testid="capture-candidates">
          {candidates.map((candidate) => (
            <li
              key={candidate.id ?? candidate.url}
              className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-card sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col">
                <span className="font-medium">{candidate.title || hostOf(candidate.url)}</span>
                <a
                  href={candidate.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 truncate text-sm text-muted-foreground underline underline-offset-4"
                >
                  {hostOf(candidate.url)}
                  <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
                </a>
              </div>
              <Button
                type="button"
                size="xl"
                variant="outline"
                className="shrink-0 bg-card"
                disabled={busy}
                onClick={() => pick.mutate(candidate.url)}
              >
                {pick.isPending && pick.variables === candidate.url ? (
                  <Spinner data-icon="inline-start" />
                ) : null}
                {t("linkSearch.usePage")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {pick.error ? (
        <p className="text-sm text-destructive" role="alert">
          {errorMessage(pick.error)}
        </p>
      ) : null}

      {asksForWebsite && search.handle ? (
        <form
          className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-card sm:p-5"
          data-testid="creator-website-form"
          onSubmit={(event) => {
            event.preventDefault();
            website.mutate(String(new FormData(event.currentTarget).get("website") ?? ""));
          }}
        >
          <Field data-invalid={Boolean(website.error)}>
            <FieldLabel htmlFor="creator-website" className="text-[15px]">
              {t("linkSearch.websiteLabel", { handle: search.handle })}
            </FieldLabel>
            <FieldDescription>{t("linkSearch.websiteHint")}</FieldDescription>
            <Input
              id="creator-website"
              name="website"
              inputMode="url"
              autoComplete="url"
              onPaste={pasteLinkOnly}
              placeholder={t("linkSearch.websitePlaceholder")}
              required
              defaultValue={search.state === "notFound" && search.site ? search.site : undefined}
              className="h-11 rounded-xl bg-background text-base"
            />
            <FieldError>{errorMessage(website.error)}</FieldError>
          </Field>
          <Button type="submit" size="xl" className="self-start" disabled={busy}>
            {website.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SearchIcon data-icon="inline-start" aria-hidden="true" />
            )}
            {t("linkSearch.search")}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
