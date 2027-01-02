/**
 * An edited constants or prompt file reaches the next request in the same server process, also when
 * only a module it imports changed. A request never sees the handler of one save with the constants
 * of another.
 */
import { afterAll, expect, test } from "bun:test";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createDevFixture, functionSource, startDev } from "./dev-reload.fixture.js";

const fixture = createDevFixture();
const alpha = "src/services/alpha";

/** Writes one constants file of the `alpha` service. */
const writeConstants = (name: string, values: string, imports = "") =>
  fixture.write(
    `${alpha}/constants/${name}.constants.ts`,
    `import { defineConstants } from "relkit";
${imports}
export default defineConstants(${values}, { id: "alpha.${name}" });
`,
  );

/** Writes the module the `limits` constants import. */
const writeHelper = (base: number) =>
  fixture.write(`${alpha}/helpers/base.ts`, `export const base = ${base};\n`);

const writePrompt = (text: string) =>
  fixture.write(
    `${alpha}/prompts/greeting.prompt.ts`,
    `import { definePrompt } from "relkit";

export const greeting = definePrompt("${text}", { id: "alpha.greeting" });
`,
  );

/**
 * Writes a handler that returns one expression, which may not hold a double quote, with the
 * constants it lists or the ambient ones.
 */
const writeHandler = (name: string, expression: string, listed?: string) => {
  const list = listed === undefined ? "" : `  dependencies: { constants: ["${listed}"] },\n`;
  fixture.write(
    `${alpha}/functions/${name}.function.ts`,
    functionSource(name, `\${${expression}}`)
      .replace("  handler: async () =>", `${list}  handler: async (_input, context) =>`)
      .replace(/message: "(.*?)"/, "message: `$1`"),
  );
};

const HELPER = 'import { base } from "../helpers/base.js";\n';
const FLAT = "{ max: base, start: new Date().toISOString() }";
const NESTED = '{ "alpha.limits": { max: base, start: new Date().toISOString() } }';

writeHelper(1);
writeConstants("limits", FLAT, HELPER);
writePrompt("hello");
writeHandler("a1", "context.constants.alpha.limits.max.toFixed()", "alpha.limits");
writeHandler("a2", "context.prompts.greeting");
const dev = await startDev(fixture.root);
const before = await dev.waitFor("/a1", "a1 1");

afterAll(async () => {
  await dev.stop();
  fixture.remove();
}, 60_000);

test(
  "serves the constants of an edited helper module, and an added file with the same key",
  async () => {
    writeHelper(2);
    expect((await dev.waitFor("/a1", "a1 2")).pid).toBe(before.pid);

    writeConstants("caps", "{ max: 3 }");
    writeHandler("a1", "context.constants.alpha.caps.max", "alpha");
    await dev.waitFor("/a1", "a1 3");
  },
  { timeout: 300_000 },
);

test(
  "serves constants that change shape with their handler, and back",
  async () => {
    writeHandler("a1", "context.constants.alpha.limits.max.toFixed()", "alpha.limits");
    const { pid } = await dev.waitFor("/a1", "a1 2");

    writeConstants("limits", NESTED, HELPER);
    writeHandler(
      "a1",
      "context.constants.alpha.limits['alpha.limits'].max.toFixed() + ' nested'",
      "alpha.limits",
    );
    expect((await dev.waitFor("/a1", "a1 2 nested")).pid).toBe(pid);

    writeConstants("limits", FLAT, HELPER);
    writeHandler("a1", "context.constants.alpha.limits.max.toFixed() + ' flat'", "alpha.limits");
    expect((await dev.waitFor("/a1", "a1 2 flat")).pid).toBe(pid);
  },
  { timeout: 300_000 },
);

test(
  "answers every request during reloads with the handler and constants of one save",
  async () => {
    // One module names the key for both, so a single save changes the constants and their reader.
    const writeKey = (key: string) =>
      fixture.write(`${alpha}/helpers/key.ts`, `export const key = "${key}" as const;\n`);
    writeKey("k0");
    writeConstants("keyed", "{ [key]: key }", 'import { key } from "../helpers/key.js";\n');
    writeHandler("a1", "key + context.constants.alpha.keyed[key].toUpperCase()", "alpha.keyed");
    const handler = `${alpha}/functions/a1.function.ts`;
    fixture.write(handler, `import { key } from "../helpers/key.js";\n${fixture.read(handler)}`);
    await dev.waitFor("/a1", "a1 k0K0");

    let stopped = false;
    const failures: string[] = [];
    const requests = Array.from({ length: 4 }, async () => {
      while (!stopped) {
        try {
          const response = await dev.request("/a1", { signal: AbortSignal.timeout(60_000) });
          const body = await response.text();
          if (response.status !== 200) failures.push(`${response.status} ${body}`);
        } catch (error) {
          failures.push(String(error));
        }
        await Bun.sleep(5);
      }
    });
    try {
      for (const key of ["k1", "k2", "k3"]) {
        writeKey(key);
        await dev.waitFor("/a1", `a1 ${key}${key.toUpperCase()}`);
      }
    } finally {
      stopped = true;
      await Promise.all(requests);
    }
    expect(failures).toEqual([]);
  },
  { timeout: 300_000 },
);

test(
  "serves an edited prompt to a handler without a dependency list",
  async () => {
    const { pid } = await dev.waitFor("/a2", "a2 hello");
    writePrompt("welcome");
    expect((await dev.waitFor("/a2", "a2 welcome")).pid).toBe(pid);
  },
  { timeout: 300_000 },
);

test(
  "a running request keeps its constants, and a function it calls after the reload does too",
  async () => {
    const started = join(fixture.root, ".relkit/started");
    const gate = join(fixture.root, ".relkit/gate");
    writeConstants("limits", "{ old: 1 }");
    writeHandler("a2", "JSON.stringify(context.constants.alpha.limits)", "alpha.limits");
    writeHandler("a1", "(await context.functions.alpha.a2({})).message", "alpha.limits");
    const handler = `${alpha}/functions/a1.function.ts`;
    fixture.write(
      handler,
      fixture
        .read(handler)
        .replace('constants: ["alpha.limits"]', 'functions: ["alpha.a2"]')
        .replace(
          "    return {",
          `    await Bun.write("${started}", "");
    while (!(await Bun.file("${gate}").exists())) await Bun.sleep(10);
    return {`,
        ),
    );
    await dev.waitFor("/a2", 'a2 {"old":1}');
    // Both files were one save or two; the gate below needs the new a1 as well.
    await Bun.write(gate, "");
    await dev.waitFor("/a1", 'a1 a2 {"old":1}');
    rmSync(gate);
    rmSync(started);

    const running = dev.request("/a1", { signal: AbortSignal.timeout(120_000) });
    while (!existsSync(started)) await Bun.sleep(10);
    writeConstants("limits", "{ next: 2 }");
    await dev.waitFor("/a2", 'a2 {"next":2}');
    await Bun.write(gate, "");

    expect(await (await running).json()).toMatchObject({ message: 'a1 a2 {"old":1}' });
  },
  { timeout: 300_000 },
);

test(
  "drops a deleted constants file from a list of the whole service",
  async () => {
    writeConstants("limits", "{ max: 1 }");
    writeHandler("a1", "Object.keys(context.constants.alpha).join()", "alpha");
    await dev.waitFor("/a1", "a1 caps,keyed,limits");
    rmSync(join(fixture.root, alpha, "constants/caps.constants.ts"));
    await dev.waitFor("/a1", "a1 keyed,limits");
  },
  { timeout: 300_000 },
);
