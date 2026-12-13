/**
 * The iPhone "Save to Foodorio" Shortcut posts shared links here with the
 * member's share token. See src/capture/share-endpoint.ts; the setup steps
 * for members are at /household/share-setup. This static route takes
 * precedence over Payload's `/api/[...slug]` catch-all.
 */
import config from "@payload-config";
import { getPayload } from "payload";

import { handleShareCapture, shareMethodNotAllowed } from "@/capture/share-endpoint";

export const dynamic = "force-dynamic";

const appOrigins = [process.env.APP_ORIGIN, process.env.NEXT_PUBLIC_APP_URL]
  .filter((origin): origin is string => Boolean(origin))
  .map((origin) => origin.replace(/\/+$/, ""));

export async function POST(request: Request) {
  const startedAt = performance.now();
  const payload = await getPayload({ config });
  return handleShareCapture(request, payload, {
    appOrigins,
    timing: { startedAt, payloadReadyAt: performance.now() },
  });
}

export function GET(request: Request) {
  return shareMethodNotAllowed(request);
}
