"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardPasteIcon, LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

import { extractLinkFromText } from "@/capture/shared-url";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { SubmitCaptureDocument } from "@/graphql/generated/graphql";
import { useServerMessage } from "@/i18n/use-server-message";
import { graphqlClient } from "@/lib/graphql-client";

import { PENDING_CAPTURES_QUERY_KEY } from "./capture-drafts-data";
import { pasteLinkOnly } from "./link-input";

/** Starts a Capture from a link, then opens the new draft (or the existing Recipe/draft). */
export function useSubmitCapture(onCaptured?: () => void) {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (url: string) =>
      graphqlClient.request({ document: SubmitCaptureDocument, variables: { url } }),
    onSuccess: async ({ submitCapture }) => {
      await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
      onCaptured?.();
      router.push(
        submitCapture.recipeId
          ? `/recipes/${submitCapture.recipeId}`
          : `/captures/${submitCapture.draftId}`,
      );
    },
  });
}

/**
 * Paste a Source URL: opens the new draft, or the existing Recipe/draft.
 * `onCaptured` runs after a successful submit (the Capture sheet closes).
 */
export function CaptureForm({
  onCaptured,
  autoFocus = false,
}: {
  onCaptured?: () => void;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation("capture");
  const { errorMessage } = useServerMessage();
  const inputRef = useRef<HTMLInputElement>(null);
  const submit = useSubmitCapture(onCaptured);
  const [noLink, setNoLink] = useState(false);
  // The Clipboard API is missing on some browsers and insecure origins.
  const canPaste = useSyncExternalStore(
    () => () => {},
    () => typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function",
    () => false,
  );

  // Runs only on a tap: reading the clipboard on open would show an iOS permission bubble.
  const pasteLink = async () => {
    try {
      const link = extractLinkFromText(await navigator.clipboard.readText());
      if (inputRef.current && link) {
        inputRef.current.value = link;
        setNoLink(false);
        inputRef.current.focus();
      } else {
        setNoLink(true);
        inputRef.current?.focus();
      }
    } catch {
      // Refused or unreadable: the member can still type or long-press paste.
      inputRef.current?.focus();
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // A pasted share sentence keeps only its link; the field shows what is captured.
        const link = extractLinkFromText(
          String(new FormData(event.currentTarget).get("sourceUrl") ?? ""),
        );
        setNoLink(!link);
        if (link) {
          if (inputRef.current) inputRef.current.value = link;
          submit.mutate(link);
        }
      }}
    >
      <Field data-invalid={noLink || Boolean(submit.error)}>
        <FieldLabel htmlFor="source-url" className="text-[15px]">
          {t("entry.link.label")}
        </FieldLabel>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-0 basis-full sm:flex-1">
            <LinkIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={inputRef}
              id="source-url"
              name="sourceUrl"
              type="text"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus={autoFocus}
              placeholder="https://…"
              onPaste={pasteLinkOnly}
              onChange={() => setNoLink(false)}
              aria-invalid={noLink || Boolean(submit.error)}
              className="h-12 rounded-xl bg-background pr-3 pl-10 text-base"
            />
          </div>
          {canPaste ? (
            <Button type="button" variant="outline" size="xl" className="flex-1 px-2 sm:flex-none" onClick={pasteLink}>
              <ClipboardPasteIcon aria-hidden="true" data-icon="inline-start" />
              {t("entry.link.paste")}
            </Button>
          ) : null}
          <Button type="submit" size="xl" className="flex-1 px-2 sm:flex-none" disabled={submit.isPending}>
            {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
            {t("entry.link.submit")}
          </Button>
        </div>
        <FieldError>{noLink ? t("entry.link.noLink") : errorMessage(submit.error)}</FieldError>
      </Field>
    </form>
  );
}
