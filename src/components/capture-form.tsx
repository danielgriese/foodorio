"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardPasteIcon, LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useSyncExternalStore } from "react";

import { extractFirstUrl } from "@/capture/shared-url";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { SubmitCaptureDocument } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";

import { PENDING_CAPTURES_QUERY_KEY } from "./app-header";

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
  const inputRef = useRef<HTMLInputElement>(null);
  const submit = useSubmitCapture(onCaptured);
  // The Clipboard API is missing on some browsers and insecure origins.
  const canPaste = useSyncExternalStore(
    () => () => {},
    () => typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function",
    () => false,
  );

  // Runs only on a tap: reading the clipboard on open would show an iOS permission bubble.
  const pasteLink = async () => {
    try {
      const link = extractFirstUrl(await navigator.clipboard.readText());
      if (inputRef.current && link) {
        inputRef.current.value = link;
        inputRef.current.focus();
      }
    } catch {
      // Refused or unreadable: the member can still type or long-press paste.
      inputRef.current?.focus();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const url = String(new FormData(event.currentTarget).get("sourceUrl") ?? "");
        submit.mutate(url);
      }}
    >
      <Field data-invalid={Boolean(submit.error)}>
        <FieldLabel htmlFor="source-url" className="text-[15px]">
          Paste a recipe link
        </FieldLabel>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <LinkIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={inputRef}
              id="source-url"
              name="sourceUrl"
              type="url"
              inputMode="url"
              autoComplete="url"
              autoFocus={autoFocus}
              placeholder="https://…"
              required
              aria-invalid={Boolean(submit.error)}
              className="h-12 rounded-xl bg-background pr-3 pl-10 text-base"
            />
          </div>
          {canPaste ? (
            <Button type="button" variant="outline" size="xl" onClick={pasteLink}>
              <ClipboardPasteIcon aria-hidden="true" data-icon="inline-start" />
              Paste link
            </Button>
          ) : null}
          <Button type="submit" size="xl" disabled={submit.isPending}>
            {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
            Capture
          </Button>
        </div>
        <FieldError>{graphqlErrorMessage(submit.error)}</FieldError>
      </Field>
    </form>
  );
}
