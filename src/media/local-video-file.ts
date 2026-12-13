import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { localVideoDir, localVideoPath } from "./video-storage";

/**
 * Serves a locally stored video (development only) with HTTP Range
 * support: iOS Safari asks for byte ranges and refuses to play a `<video>`
 * whose server always answers 200 with the whole file. CORS is open, so a
 * canvas may read a frame ("Use this frame as Recipe image"), like a
 * public bucket with a CORS rule.
 */
const BASE_HEADERS = {
  "Accept-Ranges": "bytes",
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "public, max-age=31536000, immutable",
  "Content-Type": "video/mp4",
  "Cross-Origin-Resource-Policy": "cross-origin",
};

type ByteRange = { start: number; end: number };

/** Parses one `bytes=` range; null for none, "invalid" when unsatisfiable. */
export function parseRange(header: string | null, size: number): ByteRange | null | "invalid" {
  if (!header) {
    return null;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());

  if (!match || (match[1] === "" && match[2] === "")) {
    // Several ranges or a malformed header: serve the whole file (RFC 9110).
    return null;
  }

  let start: number;
  let end: number;

  if (match[1] === "") {
    // Suffix range: the last N bytes.
    const suffix = Number(match[2]);
    if (suffix === 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }

  return start >= size || start > end ? "invalid" : { start, end };
}

export async function serveLocalVideo(
  request: Request,
  name: string,
  dir = localVideoDir(),
): Promise<Response> {
  const file = localVideoPath(`videos/${name}`, dir);

  if (!file) {
    return new Response("Not found", { status: 404 });
  }

  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const range = parseRange(request.headers.get("range"), size);
  const head = request.method === "HEAD";

  if (range === "invalid") {
    return new Response(null, {
      status: 416,
      headers: { ...BASE_HEADERS, "Content-Range": `bytes */${size}` },
    });
  }

  const { start, end } = range ?? { start: 0, end: size - 1 };
  const body = head
    ? null
    : (Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>);

  return new Response(body, {
    status: range ? 206 : 200,
    headers: {
      ...BASE_HEADERS,
      "Content-Length": String(end - start + 1),
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    },
  });
}
