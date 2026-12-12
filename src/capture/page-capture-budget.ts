/**
 * Byte budgets for the "Capture this page" bookmarklet. Vercel rejects a
 * request body over about 4.5 MB (413), so every request stays under 4.0 MB
 * in encoded bytes. Two requests carry the page: the bookmarklet's
 * multipart/form-data POST to /captures/from-page (raw UTF-8, no
 * percent-encoding), then the confirm page's JSON GraphQL request. The
 * bookmarklet measures HTML as its JSON-encoded UTF-8 size, which is never
 * smaller than its multipart size, so one measure covers both requests.
 */
export const PAGE_REQUEST_BUDGET_BYTES = 4_000_000;
/** JSON-encoded UTF-8 bytes of the page HTML. */
export const PAGE_HTML_BUDGET_BYTES = 2_000_000;
/** Bytes (the data URL is ASCII) of the recipe image data URL. */
export const PAGE_IMAGE_BUDGET_BYTES = 1_600_000;
/** Room for multipart boundaries, the GraphQL query text, and JSON syntax. */
export const PAGE_REQUEST_OVERHEAD_BYTES = 6_000;
