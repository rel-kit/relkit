/**
 * `props` and hook replacements of `@relkit/testing` (design D21, Labs): both are keyed by service
 * name, props hold a record of values and hooks hold functions by hook word.
 */
import { createTestApplication, invokeFunction } from "@relkit/testing";
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

const greet = defineFunction({
  id: "greeter.greet",
  input: s.object({ name: s.string() }),
  output: s.string(),
  handler: async ({ name }) => name,
});
const shout = async ({ name }: { readonly name: string }) => name.toUpperCase();

await invokeFunction(greet, { name: "Ada" }, { props: { greeter: { appName: "test" } } });
await invokeFunction(
  greet,
  { name: "Ada" },
  { clients: { hooks: { greeter: { formatName: shout } } } },
);
await createTestApplication(
  { env: {} },
  { props: { greeter: { appName: "test" } }, hooks: { greeter: { formatName: shout } } },
);

// @ts-expect-error props are keyed by service name, each a record of values
await invokeFunction(greet, { name: "Ada" }, { props: { greeter: "test" } });
await invokeFunction(
  greet,
  { name: "Ada" },
  // @ts-expect-error a hook replacement is a function
  { clients: { hooks: { greeter: { formatName: "x" } } } },
);
// @ts-expect-error hooks are keyed by service name, then hook word
await createTestApplication({ env: {} }, { hooks: { greeter: shout } });
