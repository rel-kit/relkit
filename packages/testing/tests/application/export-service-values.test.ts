/**
 * Props and hooks of an exported service in the package's own tests (design D21): the `dev` props and
 * the hook's default apply when the test gives nothing; `props` replaces the `dev` props;
 * `clients.hooks` of `invokeFunction` and `hooks` of `createTestApplication` replace a hook; an
 * invalid prop fails with `RELKIT_SERVICE_IMPORT_PROPS_INVALID`.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineEnv } from "relkit/config";
import { defineFunction } from "relkit/functions";
import { bindDescriptorIdentity } from "relkit/host";
import { s } from "relkit/schema";
import { defineService, exportService } from "relkit/services";
import { createTestApplication, type TestApplication } from "../../src/application.js";
import { invokeFunction } from "../../src/invoke-function.js";

/** The context `greet` reads; the registry that would type it is not generated here. */
interface GreeterContext {
  readonly props: { readonly greeting: string; readonly appName: string };
  readonly hooks: {
    readonly greeter: {
      readonly formatName: (input: { readonly name: string }) => Promise<string>;
    };
  };
}

const greet = defineFunction({
  id: "greeter.greet",
  input: s.object({ name: s.string() }),
  output: s.string(),
  dependencies: { hooks: ["greeter.formatName"] } as never,
  handler: async ({ name }, context) => {
    const { props, hooks } = context as unknown as GreeterContext;
    return `${props.greeting}, ${await hooks.greeter.formatName({ name })}, from ${props.appName}`;
  },
});
const greeter = defineService({ functions: ["greeter.greet"] as never });
exportService(greeter, {
  props: s.object({ greeting: s.string().default("Hello"), appName: s.string() }),
  hooks: {
    formatName: exportService.hook({
      description: "The name as the greeting shows it.",
      input: s.object({ name: s.string() }),
      output: s.string(),
      default: ({ name }) => name,
    }),
  },
  dev: { props: { appName: "dev" } },
});
// What the generated manifest does in the package's own project.
bindDescriptorIdentity(greeter, "greeter");
bindDescriptorIdentity(greet, "greeter.greet");

const shout = async ({ name }: { readonly name: string }) => name.toUpperCase();
let root: string | undefined;
let application: TestApplication | undefined;

afterEach(async () => {
  await application?.close();
  application = undefined;
  if (root !== undefined) await rm(root, { recursive: true, force: true });
  root = undefined;
});

test("the dev props and the hook's default apply when the test gives nothing", async () => {
  expect(await invokeFunction(greet, { name: "Ada" })).toBe("Hello, Ada, from dev");
});

test("props replace the dev props, with the schema's defaults", async () => {
  expect(
    await invokeFunction(greet, { name: "Ada" }, { props: { greeter: { appName: "test" } } }),
  ).toBe("Hello, Ada, from test");
  expect(
    await invokeFunction(
      greet,
      { name: "Ada" },
      { props: { greeter: { appName: "test", greeting: "Hi" } } },
    ),
  ).toBe("Hi, Ada, from test");
});

test("props of another service leave the dev props", async () => {
  expect(
    await invokeFunction(greet, { name: "Ada" }, { props: { other: { appName: "test" } } }),
  ).toBe("Hello, Ada, from dev");
});

test("clients.hooks replaces a hook with invokeFunction", async () => {
  expect(
    await invokeFunction(
      greet,
      { name: "Ada" },
      { clients: { hooks: { greeter: { formatName: shout } } } },
    ),
  ).toBe("Hello, ADA, from dev");
});

test("an invalid prop fails with its coded error", async () => {
  const failure = await invokeFunction(
    greet,
    { name: "Ada" },
    { props: { greeter: { appName: 5 } } },
  ).catch((error: unknown) => error);
  expect(failure).toMatchObject({ code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID" });
  expect(String((failure as Error).message)).toContain("appName");
});

test("createTestApplication takes props and hooks by service name", async () => {
  application = await testApplication({
    props: { greeter: { appName: "app" } },
    hooks: { greeter: { formatName: shout } },
  });
  expect(await application.runtime.invoke(greet, { name: "Ada" })).toBe("Hello, ADA, from app");
});

test("createTestApplication keeps the dev values when it is given none", async () => {
  application = await testApplication({});
  expect(await application.runtime.invoke(greet, { name: "Ada" })).toBe("Hello, Ada, from dev");
});

/** A test application in an empty project with one route, which it needs to load. */
async function testApplication(
  options: Pick<NonNullable<Parameters<typeof createTestApplication>[1]>, "props" | "hooks">,
): Promise<TestApplication> {
  root = await mkdtemp(join(tmpdir(), "relkit-export-values-"));
  await mkdir(join(root, "src/routes"), { recursive: true });
  const route = new URL("../fixtures/application-cleanup-route.ts", import.meta.url).href;
  await writeFile(
    join(root, "src/routes/route.ts"),
    `export { cleanupRoute as ALL } from ${JSON.stringify(route)};`,
  );
  return createTestApplication({ env: defineEnv({}) }, { projectRoot: root, ...options });
}
