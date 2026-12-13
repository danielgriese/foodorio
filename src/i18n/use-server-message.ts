"use client";

import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { graphqlErrorMessage } from "@/lib/graphql-client";

import { translateServerMessage } from "./server-messages";

/**
 * Translates what the server sent: `message` for a stored text (a Capture
 * warning), `errorMessage` for the error of a query or mutation.
 */
export function useServerMessage() {
  const { i18n } = useTranslation();

  const message = useCallback(
    (text: string) => translateServerMessage(text, i18n),
    [i18n],
  );
  const errorMessage = useCallback(
    (error: unknown): string | undefined => {
      const text = graphqlErrorMessage(error);
      return text === undefined ? undefined : translateServerMessage(text, i18n);
    },
    [i18n],
  );

  return { message, errorMessage };
}
