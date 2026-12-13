import type { Metadata } from "next";

import { ShareApp } from "@/components/share-app";
import { extractSharedUrl } from "@/capture/shared-url";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("capture");

  return {
    title: t("share.metaTitle"),
    robots: { index: false, follow: false },
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Landing page of the Web Share Target (`share_target` in the manifest).
 * A GET never creates a Capture: it only finds the link and shows it. The
 * member's tap on "Capture this" starts the Capture.
 */
export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const url = extractSharedUrl({
    url: first(params.url),
    text: first(params.text),
    title: first(params.title),
  });

  return <ShareApp url={url} />;
}
