import { NextResponse } from "next/server";
import { requireSessionContext, type SessionContext } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function withApiContext(
  req: Request,
  bucketPrefix = "api"
): Promise<
  | { ok: true; session: SessionContext }
  | { ok: false; response: NextResponse }
> {
  try {
    const session = await requireSessionContext();
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const isReadOnly = req.method === "GET" || req.method === "HEAD";
    const rl = checkRateLimit(
      `${bucketPrefix}:${session.userId}:${ip}`,
      isReadOnly ? 300 : undefined
    );
    if (!rl.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Rate limit exceeded. Please wait before submitting more requests.",
            code: "RATE_LIMITED",
          },
          {
            status: 429,
            headers: { "Retry-After": String(rl.retryAfterSec) },
          }
        ),
      };
    }
    return { ok: true, session };
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Authentication required", code: "UNAUTHORIZED" },
          { status: 401 }
        ),
      };
    }
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      ),
    };
  }
}
