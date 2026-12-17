/**
 * Mounting middleware a service owns by name (design D16, Labs) against the stand-in registry: the
 * name is typed from `Relkit.Names.Middleware`, `http.from` reads the named middleware's data through
 * the mount, a wrong name is a type error on the name, and a plain handler keeps working.
 */
import type { Context, Next } from "hono";
import { defineMiddleware, http, type HttpMappingOutput } from "relkit/routes";
import { s } from "relkit/schema";

export const mounted = defineMiddleware("/orders/*", "orders.tenant");
const target: "orders.tenant" = mounted.target;
const tenantId: HttpMappingOutput<ReturnType<typeof http.from<typeof mounted, "tenantId">>> =
  "acme";
void [target, tenantId];
// @ts-expect-error the named middleware provides no userId
http.from(mounted, "userId");

// Owned middleware that provides nothing gives `http.from` no field.
const audit = defineMiddleware("*", "orders.audit");
// @ts-expect-error audit provides no tenantId
http.from(audit, "tenantId");

// @ts-expect-error no service owns middleware named analytics.trak
defineMiddleware("*", "analytics.trak");

// A plain handler, as an npm package ships it, keeps the handler form.
async function securityHeaders(context: Context, next: Next): Promise<void> {
  await next();
  context.header("x-content-type-options", "nosniff");
}
const security = defineMiddleware("*", securityHeaders);
const path: string = security.path;
void path;

// The owned form takes no path-only options: a handler is required.
// @ts-expect-error owned middleware needs a handler
defineMiddleware({ provides: s.object({ tenantId: s.string() }) });
