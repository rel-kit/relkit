/**
 * The running server resolved the constants when it started, so an edited or added constants file
 * restarts it: a handler never reads an old value or the value of another constant.
 */
import { afterAll, expect, test } from "bun:test";
import { createDevFixture, functionSource, startDev } from "./dev-reload.fixture.js";

const fixture = createDevFixture();
const handler = "src/services/alpha/functions/a1.function.ts";

/** Writes one constants file of the `alpha` service; every one has the key `max`. */
const writeConstants = (name: string, max: number) =>
  fixture.write(
    `src/services/alpha/constants/${name}.constants.ts`,
    `import { defineConstants } from "relkit";

export default defineConstants({ max: ${max} }, { id: "alpha.${name}" });
`,
  );

/** Writes a handler that lists constants and returns one value of them. */
const writeHandler = (listed: string, value: string) =>
  fixture.write(
    handler,
    functionSource("a1", `\${context.constants.alpha.${value}.max}`)
      .replace(
        "  handler: async () =>",
        `  dependencies: { constants: ["${listed}"] },\n  handler: async (_input, context) =>`,
      )
      .replace(/message: "(.*?)"/, "message: `$1`"),
  );

writeConstants("limits", 1);
writeHandler("alpha.limits", "limits");
const dev = await startDev(fixture.root);

afterAll(async () => {
  await dev.stop();
  fixture.remove();
}, 60_000);

test(
  "serves an edited constant, and an added one with the same key",
  async () => {
    const before = await dev.waitFor("/a1", "a1 1");
    writeConstants("limits", 2);
    const edited = await dev.waitFor("/a1", "a1 2");
    expect(edited.pid).not.toBe(before.pid);

    writeConstants("caps", 3);
    writeHandler("alpha", "caps");
    await dev.waitFor("/a1", "a1 3");
  },
  { timeout: 300_000 },
);
