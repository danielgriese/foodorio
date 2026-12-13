/**
 * Checks the Google Cloud Storage bucket with the GCS_* values of an env
 * file: uploads a tiny test object, reads it through its public URL, checks
 * Range and CORS, confirms the bucket cannot be listed publicly, and deletes
 * the test object. Prints pass/fail lines only, never a credential.
 *
 *   npm run storage:check            # .env
 *   npm run storage:check -- <file>  # another env file
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

import { gcsConfigFromEnv, gcsPublicUrl } from "../src/media/video-storage";

const ORIGINS = ["https://foodorio.vercel.app", "http://localhost:3100"];
const EXPOSED = ["content-range", "accept-ranges", "content-length"];

let failed = false;

function report(ok: boolean, label: string, detail = ""): void {
  failed ||= !ok;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
}

async function step(label: string, run: () => Promise<string | void>): Promise<boolean> {
  try {
    const problem = await run();
    report(!problem, label, problem ?? "");
    return !problem;
  } catch (error) {
    report(false, label, error instanceof Error ? error.message.split("\n")[0] : "unknown error");
    return false;
  }
}

async function main(): Promise<void> {
  const file = process.argv[2] ?? ".env";

  if (!existsSync(file)) {
    report(false, `env file ${file} exists`);
    return;
  }

  const config = gcsConfigFromEnv(parseEnv(readFileSync(file, "utf8")) as NodeJS.ProcessEnv);
  report(Boolean(config), "GCS_BUCKET, GCS_CLIENT_EMAIL and GCS_PRIVATE_KEY are set");

  if (!config) {
    return;
  }

  report(config.privateKey.includes("\n"), "GCS_PRIVATE_KEY has line breaks after reading");

  const { Storage } = await import("@google-cloud/storage");
  const storage = new Storage({
    projectId: config.projectId,
    credentials: { client_email: config.clientEmail, private_key: config.privateKey },
  });
  const key = `checks/${randomBytes(16).toString("hex")}.txt`;
  const object = storage.bucket(config.bucket).file(key);
  const url = gcsPublicUrl(config.bucket, key);
  const body = `foodorio storage check ${key}`;

  const uploaded = await step(`upload a test object to bucket ${config.bucket}`, async () => {
    await object.save(body, {
      resumable: false,
      contentType: "text/plain",
      metadata: { cacheControl: "no-store" },
    });
  });

  if (!uploaded) {
    return;
  }

  await step("read the object with the service account", async () => {
    const [data] = await object.download();
    return data.toString() === body ? undefined : "content differs";
  });

  await step("read the object through its public URL, no sign-in", async () => {
    const response = await fetch(url);
    if (response.status !== 200) return `HTTP ${response.status}`;
    return (await response.text()) === body ? undefined : "content differs";
  });

  await step("Range request returns a part (206)", async () => {
    const response = await fetch(url, { headers: { Range: "bytes=0-7" } });
    await response.arrayBuffer();
    return response.status === 206 ? undefined : `HTTP ${response.status}`;
  });

  for (const origin of ORIGINS) {
    await step(`CORS allows ${origin}`, async () => {
      const response = await fetch(url, { headers: { Origin: origin, Range: "bytes=0-7" } });
      await response.arrayBuffer();
      const allowed = response.headers.get("access-control-allow-origin");
      if (allowed !== origin && allowed !== "*") return `allow-origin is ${allowed ?? "missing"}`;
      const exposed = (response.headers.get("access-control-expose-headers") ?? "").toLowerCase();
      const missing = EXPOSED.filter((name) => !exposed.includes(name));
      return missing.length ? `not exposed: ${missing.join(", ")}` : undefined;
    });
  }

  await step("CORS refuses an unknown origin", async () => {
    const response = await fetch(url, { headers: { Origin: "https://example.com" } });
    await response.arrayBuffer();
    const allowed = response.headers.get("access-control-allow-origin");
    return allowed ? `allow-origin is ${allowed}` : undefined;
  });

  await step("the public cannot list the bucket", async () => {
    const list = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(config.bucket)}/o?maxResults=1`;
    const response = await fetch(list);
    await response.arrayBuffer();
    return response.status === 401 || response.status === 403 ? undefined : `HTTP ${response.status}`;
  });

  await step("delete the test object", async () => {
    await object.delete();
    const response = await fetch(url);
    await response.arrayBuffer();
    return response.status === 404 ? undefined : `still readable, HTTP ${response.status}`;
  });
}

main()
  .catch((error: unknown) => {
    report(false, "storage check ran", error instanceof Error ? error.message.split("\n")[0] : "unknown error");
  })
  .finally(() => {
    console.log(failed ? "RESULT: FAIL" : "RESULT: PASS");
    process.exit(failed ? 1 : 0);
  });
