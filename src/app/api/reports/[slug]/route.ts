import { clientIpFromRequest, publicReportRateLimiter } from "@/lib/utils/rateLimit";
import { getReportBySlug } from "@/lib/supabase/server";
import { jsonError } from "@/lib/utils/http";

/** GET /api/reports/[slug] — fetch a previously saved (already redacted) report. */
export async function GET(request: Request, ctx: RouteContext<"/api/reports/[slug]">) {
  const { slug } = await ctx.params;
  const limit = publicReportRateLimiter.check(`public-report:${clientIpFromRequest(request)}`);
  if (!limit.allowed) {
    return jsonError(429, "rate_limited", `Too many requests. Try again in ${limit.retryAfterSeconds}s.`, {
      retryAfterSeconds: limit.retryAfterSeconds,
    });
  }
  const report = await getReportBySlug(slug);
  if (!report) {
    return jsonError(404, "not_found", "Report not found. It may have been created in a local session that has since restarted.");
  }
  return Response.json({ report });
}
