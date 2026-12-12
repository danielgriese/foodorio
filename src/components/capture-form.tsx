"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { SubmitCaptureDocument } from "@/graphql/generated/graphql";
import { graphqlClient, graphqlErrorMessage } from "@/lib/graphql-client";

import { PENDING_CAPTURES_QUERY_KEY } from "./app-header";

/** Paste a Source URL: opens the new draft, or the existing Recipe/draft. */
export function CaptureForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const submit = useMutation({
    mutationFn: (url: string) =>
      graphqlClient.request({ document: SubmitCaptureDocument, variables: { url } }),
    onSuccess: async ({ submitCapture }) => {
      await queryClient.invalidateQueries({ queryKey: PENDING_CAPTURES_QUERY_KEY });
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
        <FieldLabel htmlFor="source-url">Add a recipe from a link</FieldLabel>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="source-url"
            name="sourceUrl"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://…"
            required
            aria-invalid={Boolean(submit.error)}
            className="h-11"
          />
          <Button type="submit" size="lg" className="min-h-11" disabled={submit.isPending}>
            {submit.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <LinkIcon data-icon="inline-start" aria-hidden="true" />
            )}
            Capture
          </Button>
        </div>
        <FieldError>{graphqlErrorMessage(submit.error)}</FieldError>
      </Field>
    </form>
  );
}
