"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardPasteIcon, LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { SubmitCaptureDocument } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";

import { PENDING_CAPTURES_QUERY_KEY } from "./app-header";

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
  const router = useRouter();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const submit = useMutation({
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
              className="h-12 rounded-xl bg-background pr-12 pl-10 text-base"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-touch"
              className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground"
              aria-label="Paste from clipboard"
              onClick={async () => {
                try {
                  const text = await navigator.clipboard.readText();
                  if (inputRef.current && text) {
                    inputRef.current.value = text.trim();
                  }
                } catch {
                  inputRef.current?.focus();
                }
              }}
            >
              <ClipboardPasteIcon aria-hidden="true" />
            </Button>
          </div>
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
