import config from "@payload-config";
import { NextResponse } from "next/server";
import { createLocalReq, getPayload, type PayloadRequest } from "payload";

import type { MemberPhotoUpload } from "./media-storage";
import { memberMessage } from "../i18n/server-messages";

/**
 * Shared parts of the photo upload route handlers (Capture photos, dish
 * photo, Recipe photo). File uploads stay outside GraphQL; each route
 * authenticates the member and passes a member request (access control
 * on) to the application operation.
 */
export async function memberRequest(
  request: Request,
): Promise<{ req: PayloadRequest } | { response: NextResponse }> {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: request.headers });

  if (!user) {
    return {
      response: NextResponse.json(
        { error: memberMessage("photos.signInFirst") },
        { status: 401 },
      ),
    };
  }

  return { req: await createLocalReq({ user }, payload) };
}

export async function toMemberPhoto(file: File): Promise<MemberPhotoUpload> {
  return {
    data: Buffer.from(await file.arrayBuffer()),
    mimeType: file.type,
    name: file.name || "photo.jpg",
  };
}

/** The non-empty files of one multipart field. */
export function formFiles(form: FormData, field: string): File[] {
  return form
    .getAll(field)
    .filter((value): value is File => value instanceof File && value.size > 0);
}

export function uploadError(error: unknown, fallback: string): NextResponse {
  return NextResponse.json(
    { error: error instanceof Error ? error.message : fallback },
    { status: 400 },
  );
}

/** Parses a positive integer route id, or null. */
export function routeId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
