import config from "@payload-config";
import { NextResponse } from "next/server";
import { createLocalReq, getPayload, loginOperation } from "payload";

type RouteContext = {
  params: Promise<{ accessKey: string }>;
};

export async function GET(request: Request, { params }: RouteContext) {
  const { accessKey } = await params;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") ?? "http";
  const origin = host ? `${protocol}://${host}` : new URL(request.url).origin;
  const payload = await getPayload({ config });
  const accesses = await payload.find({
    collection: "product-accesses",
    where: { accessKey: { equals: accessKey } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
  });
  const access = accesses.docs[0];

  if (!access) {
    return NextResponse.redirect(new URL("/?access=invalid", origin));
  }

  const payloadRequest = await createLocalReq({}, payload);
  const { token } = await loginOperation({
    collection: payload.collections["product-accesses"],
    data: { username: access.username, password: accessKey },
    overrideAccess: true,
    req: payloadRequest,
  });

  if (!token) {
    return NextResponse.redirect(new URL("/?access=invalid", origin));
  }

  const response = NextResponse.redirect(new URL("/", origin));
  response.cookies.set("payload-token", token, {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}
