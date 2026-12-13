import type { ClipboardEvent } from "react";

import { extractLinkFromText } from "@/capture/shared-url";

/**
 * `onPaste` for a field that takes a link. A pasted share sentence ("Look at
 * this recipe: Title https://cookidoo.be/...") is replaced by the link in it,
 * so the member sees what will be captured. Text without a link pastes as usual.
 */
export function pasteLinkOnly(event: ClipboardEvent<HTMLInputElement>): void {
  const link = extractLinkFromText(event.clipboardData.getData("text"));

  if (link) {
    event.preventDefault();
    event.currentTarget.value = link;
  }
}
