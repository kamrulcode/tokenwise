import { NextResponse, type NextRequest } from "next/server";

/**
 * Next.js 16 Proxy (formerly middleware). Kept intentionally tiny: security
 * headers for API responses. Rate limiting lives in the route handlers
 * (src/lib/utils/rateLimit.ts) next to the logic it protects, and the hard spend
 * cap lives in the database — neither belongs in edge proxy code.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cache-Control", "no-store");
  void request;
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
