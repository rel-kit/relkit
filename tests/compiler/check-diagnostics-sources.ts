/** Sources of the fixture whose `RELKIT_*` type diagnostics `check-diagnostics.test.ts` pins. */

const ROUTES = `import service from "../../users/service.js";
import { defineRoute, defineServiceRoutes } from "relkit/routes";
`;

const EVENTS = `import { defineEventFunction as reaction } from "relkit/events";
import { z } from "relkit/schema";
`;

/** Authored files by project path. */
export const CHECK_DIAGNOSTIC_SOURCES: Readonly<Record<string, string>> = {
  "src/users/service.ts": `import { defineFunction } from "relkit/functions";
import { defineService } from "relkit/services";
import { z } from "relkit/schema";
const example = defineFunction({ id: "users.example", input: z.object({ value: z.string() }),
  output: z.object({ value: z.string() }), handler: async ({ value }) => ({ value }) });
export default defineService({ functions: { example } });
`,
  // Route modules: valid.
  "src/routes/valid/route.ts": `${ROUTES}export const GET = defineRoute({ target: service.example });
export const { POST } = defineServiceRoutes(service, { POST: "example" });
export const PUT = defineRoute({ handler: () => new Response("ok") });
export type Extra = { readonly a: string };
export interface Other { readonly b: string }
`,
  "src/routes/valid-map/route.ts": `${ROUTES}export default defineServiceRoutes(service, { GET: "example" });
`,
  // Route modules: unsupported exports.
  "src/routes/named/route.ts": `${ROUTES}// A comment before the export.
export const TRACE = defineRoute({ target: service.example });
export const GET = defineRoute({ target: service.example });
export function helper() {}
export { service as renamed };
`,
  "src/routes/starred/route.ts": `// A leading comment.
export * from "../../users/extra.js";
export const GET = 1 as never as import("relkit/routes").RouteDescriptor<string>;
`,
  "src/users/extra.ts": `export const first = 1;
export const second = 2;
export type Third = string;
`,
  "src/routes/default-value/route.ts": `export default { GET: "x", other: 1 };
`,
  "src/routes/default-map/route.ts": `${ROUTES}const { GET } = defineServiceRoutes(service, { GET: "example" });
export default { GET, TRACE: GET };
`,
  "src/routes/namespace/route.ts": `${ROUTES}export const GET = defineRoute({ target: service.example });
export * as tools from "../../users/extra.js";
export enum Color { Red }
export class Box {}
`,
  // Route modules: no method.
  "src/routes/empty/route.ts": `// Nothing is exported.
export {};
`,
  "src/routes/script/route.ts": `const local = 1;
`,
  "src/routes/types-only/route.ts": `export type { Third } from "../../users/extra.js";
`,
  // Route modules: not a route descriptor.
  "src/routes/untyped/route.ts": `${ROUTES}export const GET: any = defineRoute({ target: service.example });
export const POST = { kind: "route" as const, target: service.example };
export const PUT = "not a route";
export const ALL = defineRoute({ target: service.example });
export const PATCH = async () => new Response("ok");
`,
  "src/routes/table/route.ts": `${ROUTES}export const GET = defineServiceRoutes(service, { GET: "example" });
`,
  "src/routes/reexported/route.ts": `export { default as GET } from "../../users/routes.js";
`,
  "src/users/routes.ts": `import service from "./service.js";
import { defineServiceRoutes } from "relkit/routes";
export default defineServiceRoutes(service, { GET: "example" });
`,
  "src/routes/renamed/route.ts": `${ROUTES}export const { GET: POST } = defineServiceRoutes(service, { GET: "example" });
`,
  "src/routes/union/route.ts": `${ROUTES}const route = defineRoute({ target: service.example });
export const GET = Math.random() > 0.5 ? route : undefined;
export const POST = Math.random() > 0.5 ? route : route;
`,
  // Route modules: path inputs.
  "src/routes/items/[id]/[part]/route.ts": `${ROUTES.replace("../../", "../../../../")}import { http } from "relkit/routes";
export const GET = defineRoute({ target: service.example });
export const { POST } = defineServiceRoutes(service, {
  POST: { member: "example", request: http.input({ value: http.path("id") }) },
});
export const PUT = defineRoute({ handler: () => new Response("ok") });
`,
  "src/routes/mapped/[id]/route.ts": `${ROUTES.replace("../../", "../../../")}export default defineServiceRoutes(service, { GET: "example" });
`,
  // Not route modules.
  "src/routes/__tests__/route.ts": `export const anything = 1;
`,
  // Event functions.
  "src/events/consumer.ts": `${EVENTS}export const consumer = reaction({ id: "consumer", event: "created" as never, handler: () => {} });
export const reactions = { nested: { consumer } };
export const dynamic = reaction({ id: "dynamic" as string, event: "created" as never, handler: () => {} });
`,
  "src/events/invoke.ts": `import { consumer, reactions, dynamic } from "./consumer.js";
export async function run(maybe: typeof consumer | undefined) {
  await consumer.invoke({});
  (consumer as any).asTool();
  reactions.nested.consumer.invoke!({});
  (dynamic as any).invoke({});
  if (maybe) (maybe as any).invoke({});
  (maybe as any).invoke({});
  [1].map((item) => (consumer satisfies object as any).asTool(item));
}
`,
  "src/events/options.ts": `${EVENTS}reaction({ id: "bad_options", event: "created", input: z.unknown(), output: z.void(), tool: {}, trigger: {}, handler: () => {} } as any);
const input = z.unknown();
reaction({ input, event: "created", handler: () => {} } as any);
`,
  "src/events/results.ts": `${EVENTS}import { Effect } from "effect";
import { defineError } from "relkit/functions";
const failed = defineError({ id: "failed", data: z.unknown(), message: "failed" });
reaction({ id: "bad_async", event: "created" as never, handler: async () => 123 });
reaction({ id: "bad_effect", event: "created" as never, handler: () => Effect.succeed(1) });
const named = (value: { readonly total: number }) => value.total;
reaction({ id: "bad_named", event: "created" as never, handler: named });
reaction({ id: "bad_null", event: "created" as never, handler: () => null });
reaction({ id: "bad_payload", event: "orders.created" as never, handler: (data) => ({ data }) });
const handler = async () => "text";
reaction({ id: "bad_shorthand", event: "created" as never, handler });
reaction({ id: "bad_branch", event: "created" as never, handler: () => { if (Math.random() > 1) return; return { ok: true }; } });
reaction({ id: "ok_void", event: "created" as never, handler: async () => undefined });
reaction({ id: "ok_any", event: "created" as never, handler: (data: any) => data.value });
reaction({ id: "ok_effect", event: "created" as never, handler: () => Effect.void });
reaction({ id: "ok_fail", event: "created" as never, errors: [failed], handler: () => Effect.fail(failed.create(null)) });
reaction({ id: "ok_error", event: "created" as never, errors: [failed], handler: () => failed.create(null) });
reaction({ id: "ok_throw", event: "created" as never, handler: () => { throw new Error("never"); } });
`,
  // A registered event gives a handler its payload type.
  "src/events/registry.ts": `import { defineEvent, defineEventFunction } from "relkit/events";
import { z } from "relkit/schema";
export const created = defineEvent({ id: "orders.created", input: z.object({ total: z.number() }) });
declare global {
  namespace Relkit {
    interface EventRegistry { readonly "orders.created": typeof created }
  }
}
defineEventFunction({ id: "payload", event: "orders.created", handler: (data) => data.total });
defineEventFunction({ id: "optioned", event: "orders.created", tool: {}, handler: () => {} });
defineEventFunction({ id: "fine", event: "orders.created", handler: (data) => { data.total.toFixed(); } });
`,
  // Factories reached through a module of the project.
  "src/events/factories.ts": `export { defineTool as toolOf } from "relkit/tools";
export * as routing from "relkit/routes";
export * from "relkit/services";
`,
  "src/events/through.ts": `import { consumer } from "./consumer.js";
import { defineService, routing, toolOf } from "./factories.js";
toolOf({ id: "through", target: consumer } as any);
routing.defineRoute({ target: [consumer][0] } as any);
defineService({ functions: ((consumer as any)) } as any);
export const custom = { defineAgent(options: object) { return options; } };
custom.defineAgent({ target: consumer });
`,
  "src/events/targets.ts": `import { consumer, reactions } from "./consumer.js";
import { defineAgent as agent } from "relkit/agents";
import * as routes from "relkit/routes";
import { defineService } from "relkit/services";
import { defineTool } from "relkit/tools";
defineTool({ id: "invalid_tool", target: consumer } as any);
defineTool({ target: (consumer as any) } as any);
routes.defineRoute({ target: reactions.nested.consumer } as any);
defineService({ functions: { consumer, other: reactions["nested"].consumer } } as any);
agent({ id: "helper", tools: [defineTool({ id: "inner", target: consumer } as any)] } as any);
defineService({ functions: Math.random() > 1 ? { consumer } : {} } as any);
routes.defineRoute({ handler: () => { const local = consumer; return local as any; } } as any);
`,
  "src/events/shadowed.ts": `import { defineTool } from "relkit/tools";
import { consumer } from "./consumer.js";
function local(defineTool: (options: object) => void) {
  defineTool({ id: "local", target: consumer });
}
local(() => {});
export const registered = defineTool;
`,
};
