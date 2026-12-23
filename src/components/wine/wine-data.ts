"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { type TypedDocumentString, WineCollectionDocument } from "@/graphql/generated/graphql";
import { graphqlClient } from "@/lib/graphql-client";
import { jpegName, shrinkForUpload } from "@/lib/photo-upload";
import type { LabelReading } from "@/wines/label-read";
import type { WineCaptureInput } from "@/wines/wine-collection";

const WINE_COLLECTION_KEY = ["wine-collection"] as const;

/** The Household's whole Wine collection. The screens filter it. */
export function useWineCollection() {
  return useQuery({
    queryKey: WINE_COLLECTION_KEY,
    queryFn: () => graphqlClient.request({ document: WineCollectionDocument }),
    select: (data) => data.wineCollection,
  });
}

/** One change of the Wine collection; the collection is loaded again after it. */
export function useWineMutation<Result, Variables extends Record<string, unknown>>(
  document: TypedDocumentString<Result, Variables>,
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (variables: Variables) =>
      graphqlClient.request<Result>(document.toString(), variables),
    onSettled: () => client.invalidateQueries({ queryKey: WINE_COLLECTION_KEY }),
  });
}

async function send<Result>(url: string, body: FormData): Promise<Result> {
  const response = await fetch(url, { method: "POST", body, credentials: "include" });
  const result = (await response.json().catch(() => ({}))) as Result & { error?: string };

  if (!response.ok) {
    throw new Error(result.error ?? "");
  }
  return result;
}

/** Reads the label photos. Null when the label could not be read. */
export function useReadWineLabel() {
  return useMutation({
    mutationFn: async (photos: { front: Blob; back: Blob | null }) => {
      const [front, back] = await shrinkForUpload(
        photos.back ? [photos.front, photos.back] : [photos.front],
      );
      const body = new FormData();
      body.append("front", front, jpegName("front"));
      if (back) body.append("back", back, jpegName("back"));

      return (await send<{ reading: LabelReading | null }>("/wine/capture/read", body)).reading;
    },
  });
}

export function useSaveWineCapture() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({
      capture,
      front,
      back,
    }: {
      capture: WineCaptureInput;
      front: Blob | null;
      back: Blob | null;
    }) => {
      const body = new FormData();
      const named = [
        ["front", front],
        ["back", back],
      ].filter((entry): entry is [string, Blob] => entry[1] !== null);
      const photos = await shrinkForUpload(named.map(([, photo]) => photo));

      body.append("capture", JSON.stringify(capture));
      named.forEach(([name], index) => body.append(name, photos[index], jpegName(name)));

      return (await send<{ wineId: number }>("/wine/capture", body)).wineId;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: WINE_COLLECTION_KEY }),
  });
}
