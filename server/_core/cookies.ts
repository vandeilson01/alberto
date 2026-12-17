import type { CookieOptions, Request } from "express";

export function getSessionCookieOptions(_req: Request): CookieOptions {
  const forwardedHeader = _req.headers["x-forwarded-proto"];
  const forwardedProto = (Array.isArray(forwardedHeader)
    ? forwardedHeader[0]
    : forwardedHeader
  )?.split(",")[0]?.trim();
  const secure =
    forwardedProto === "https" ||
    _req.protocol === "https" ||
    process.env.NODE_ENV === "production";
  return { httpOnly: true, path: "/", sameSite: "lax", secure };
}
