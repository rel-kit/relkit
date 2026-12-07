/** Checks authoring inference for domain services and an entity's `extend` methods.
 * Compile-time assignments exercise public service and native operation contracts without acquiring resources.
 */
import { defineBetterAuthService } from "@relkit/better-auth";
import { defineDatabase, defineEntity, type Database } from "relkit/database";
import { defineEvent } from "relkit/events";
import { defineFunction, type AuthContext } from "relkit/functions";
import { defineServiceRoutes, defineServiceRoutesEffect } from "relkit/routes";
import { z } from "relkit/schema";
import { defineService } from "relkit/services";

const getOrder = defineFunction({
  id: "orders.get",
  input: z.object({ id: z.string() }),
  output: z.object({ id: z.string() }),
  handler: async ({ id }) => ({ id }),
});
const created = defineEvent({
  id: "orders.created",
  version: 1,
  input: z.object({ id: z.string() }),
});
const internal = defineFunction({
  id: "orders.internal",
  input: z.object({}),
  output: z.object({}),
  handler: async () => ({}),
});
const orders = defineService({ functions: { getOrder }, events: { created } });
const original: typeof getOrder = orders.getOrder;
void original;

defineService({});
defineService({ events: { created } });
defineServiceRoutes(orders, { GET: "getOrder", POST: { member: "getOrder", successStatus: 201 } });
// @ts-expect-error ALL is reserved for raw handlers
defineServiceRoutes(orders, { ALL: "getOrder" });
// @ts-expect-error unsupported keys must be rejected even alongside a valid method
defineServiceRoutes(orders, { GET: "getOrder", TRACE: "getOrder" });
// @ts-expect-error Effect authoring also rejects mixed valid and invalid methods
defineServiceRoutesEffect(orders, { GET: "getOrder", TRACE: "getOrder" });
// @ts-expect-error ALL remains reserved when mixed with supported methods
defineServiceRoutes(orders, { GET: "getOrder", ALL: "getOrder" });
// @ts-expect-error events cannot be route targets
defineServiceRoutes(orders, { GET: "created" });
// @ts-expect-error functions outside the public service facade cannot be selected
defineServiceRoutes(orders, { GET: "internal" });
void internal;

const User = defineEntity("User", (t) => ({ email: t.string().primary() }), {
  extend: (repo) => ({
    byEmail: (email: string) => repo.findOne({ where: { email } }),
  }),
});
const database = defineDatabase({ entities: { user: User } });
declare const contextDatabase: Database<typeof database>;
void contextDatabase.user.byEmail("user@example.com");
// @ts-expect-error an extend method takes its own arguments only
void contextDatabase.user.byEmail({ where: {} }, "user@example.com");

defineBetterAuthService({ emailAndPassword: { enabled: true } });
// @ts-expect-error the database service supplies the Better Auth database
defineBetterAuthService({ database: {} });
// @ts-expect-error basePath is inferred from the auth route
defineBetterAuthService({ basePath: "/api/auth" });

declare const authContext: AuthContext<{ readonly user: { readonly id: string } }>;
const session = await authContext.getSession();
void session?.user.id;
