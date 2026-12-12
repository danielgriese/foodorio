"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { parseAccessKey } from "@/access/parse-access-link";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

/**
 * "Paste your access link" on the signed-out screen. A Home Screen web app on
 * iPhone keeps its own cookies, separate from Safari, so a link opened in
 * Safari does not sign the app in. Pasting the link here signs in inside the
 * app itself and keeps the current page (for example a shared link).
 */
export function AccessLinkForm() {
  const queryClient = useQueryClient();
  const signIn = useMutation({
    mutationFn: async (input: string) => {
      const key = parseAccessKey(input);
      if (!key) {
        throw new Error("That is not an access link. Paste the whole link you were sent.");
      }
      // The same route the personal link opens: it sets the session cookie.
      const response = await fetch(`/enter/${encodeURIComponent(key)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok || new URL(response.url).searchParams.get("access") === "invalid") {
        throw new Error("This access link does not work. Ask for a new one on the Household screen.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
  });

  return (
    <form
      className="w-full text-left"
      onSubmit={(event) => {
        event.preventDefault();
        signIn.mutate(String(new FormData(event.currentTarget).get("accessLink") ?? ""));
      }}
    >
      <Field data-invalid={Boolean(signIn.error)}>
        <FieldLabel htmlFor="access-link" className="text-[15px]">
          Paste your access link
        </FieldLabel>
        <Input
          id="access-link"
          name="accessLink"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          placeholder="https://…/enter/…"
          aria-invalid={Boolean(signIn.error)}
          className="h-12 rounded-xl bg-background text-base"
        />
        <FieldDescription>Use this in the Home Screen app. You can paste the whole link.</FieldDescription>
        <Button type="submit" size="xl" disabled={signIn.isPending}>
          {signIn.isPending ? <Spinner data-icon="inline-start" /> : null}
          Sign in
        </Button>
        <FieldError>{signIn.error?.message}</FieldError>
      </Field>
    </form>
  );
}
