import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@prisma/client";
import { getCurrentUser, type CurrentUser } from "./auth";
import { can, type Permission } from "./permissions";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const forbidden = (msg = "You do not have permission to do this") => new ApiError(403, msg);
export const notFound = (msg = "Record not found") => new ApiError(404, msg);
export const badRequest = (msg: string) => new ApiError(400, msg);

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps a route handler: authenticates, checks permission, and turns errors into JSON.
 * Every API route goes through this, so permissions are enforced on the server.
 */
export function route<P = Record<string, string>>(
  perm: Permission | Permission[] | null,
  handler: (req: Request, user: CurrentUser, params: P) => Promise<unknown>,
) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const user = await getCurrentUser();
      if (!user) throw new ApiError(401, "Please sign in");
      if (perm) {
        const perms = Array.isArray(perm) ? perm : [perm];
        if (!perms.some((p) => can(user, p))) throw forbidden();
      }
      // basic CSRF defence: state-changing requests must come from our own origin
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
        if (origin && host && new URL(origin).host !== host) throw forbidden("Cross-site request blocked");
      }
      const params = (ctx?.params ? await ctx.params : {}) as P;
      const result = await handler(req, user, params);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    const first = e.issues[0];
    return NextResponse.json(
      { error: first ? `${first.path.join(".") || "Input"}: ${first.message}` : "Invalid input", issues: e.issues },
      { status: 422 },
    );
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return NextResponse.json({ error: "A record with this value already exists" }, { status: 409 });
    if (e.code === "P2003") return NextResponse.json({ error: "This record is linked to other records and cannot be removed" }, { status: 409 });
    if (e.code === "P2025") return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }
  console.error(e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("Invalid JSON body");
  }
  return schema.parse(json);
}
