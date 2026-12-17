import type { Context, Next } from "hono";

/** A plain Hono-style handler, as an npm package would ship it. */
export async function securityHeaders(context: Context, next: Next): Promise<void> {
  await next();
  context.header("x-content-type-options", "nosniff");
}
