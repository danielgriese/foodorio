import { NextResponse } from "next/server";
import { z } from "zod";

import { memberMessage } from "@/i18n/server-messages";
import {
  formFiles,
  memberRequest,
  toMemberPhoto,
  uploadError,
} from "@/media/photo-upload-request";
import { saveWineCapture } from "@/wines/wine-collection";
import { WINE_ESTIMATE_FIELDS, WINE_JUDGMENTS, WINE_STYLES } from "@/wines/wine-model";

const text = z.string().nullish();
const number = z.number().nullish();
const CaptureSchema = z.object({
  wineId: number,
  useNewImage: z.boolean().optional(),
  wine: z.object({
    producer: z.string(),
    name: text,
    style: z.enum(WINE_STYLES).nullish(),
    grapes: z.array(z.object({ name: z.string(), share: number, grapeKey: text })).nullish(),
    region: text,
    country: text,
    appellation: text,
    estimates: z.array(z.enum(WINE_ESTIMATE_FIELDS)).nullish(),
  }),
  purchase: z
    .object({
      count: z.number(),
      vintage: number,
      shopName: text,
      pricePerBottle: number,
      purchasedOn: text,
    })
    .nullish(),
  note: z.object({ text, vintage: number, notedOn: text, place: text }).nullish(),
  judgment: z.enum(WINE_JUDGMENTS).nullish(),
});

/**
 * Wine Capture, last step: multipart `capture` (JSON) with the reviewed
 * fields, and the optional `front` (cropped to the label) and `back` photo.
 * Saves the Wine with its Wine purchase or Wine note. Responds with
 * `{ wineId }`.
 */
export async function POST(request: Request) {
  const member = await memberRequest(request);

  if ("response" in member) {
    return member.response;
  }

  const failed = memberMessage("wine.notSaved");
  try {
    const form = await request.formData();
    const parsed = CaptureSchema.safeParse(JSON.parse(String(form.get("capture") ?? "null")));

    if (!parsed.success) {
      return NextResponse.json({ error: failed }, { status: 400 });
    }

    const [front] = formFiles(form, "front");
    const [back] = formFiles(form, "back");
    const wineId = await saveWineCapture(member.req, parsed.data, {
      front: front ? await toMemberPhoto(front) : null,
      back: back ? await toMemberPhoto(back) : null,
    });

    return NextResponse.json({ wineId });
  } catch (error) {
    return error instanceof SyntaxError
      ? NextResponse.json({ error: failed }, { status: 400 })
      : uploadError(error, failed);
  }
}
