/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
/* DO NOT MODIFY IT BECAUSE IT COULD BE REWRITTEN AT ANY TIME. */
import config from "@payload-config";
import { GRAPHQL_POST, REST_OPTIONS } from "@payloadcms/next/routes";

// Foodorio addition, keep it when Payload rewrites this file: "Get video"
// may wait for the video download service (130 s timeout, one retry when
// the service is busy). See src/media/video-downloader.ts.
export const maxDuration = 300;

export const POST = GRAPHQL_POST(config);
export const OPTIONS = REST_OPTIONS(config);
