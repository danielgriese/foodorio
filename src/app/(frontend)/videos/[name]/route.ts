import { serveLocalVideo } from "@/media/local-video-file";
import { videoStorageFromEnv } from "@/media/video-storage";

/**
 * Locally stored Source videos (development): `/videos/<hex>.mp4`, with
 * HTTP Range support. With Google Cloud Storage or Vercel Blob the player
 * loads the store's own URL and this route is not used.
 */
export const dynamic = "force-dynamic";

async function serve(request: Request, params: Promise<{ name: string }>) {
  if (videoStorageFromEnv()?.name !== "local") {
    return new Response("Not found", { status: 404 });
  }
  return serveLocalVideo(request, (await params).name);
}

export function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  return serve(request, params);
}

export function HEAD(request: Request, { params }: { params: Promise<{ name: string }> }) {
  return serve(request, params);
}
