/**
 * Rule `handle-paths`: a cache, bucket, channel or agent read on the handle by stored ID becomes the
 * nested path by service and name. Each case also checks that a second run changes nothing.
 */
import { describe, expect, test } from "bun:test";
import { handleKeyFindings } from "../../../src/compiler/check-probes/handle-key-deprecation.js";
import { parseCodeSource } from "../../../src/migration/code-parser.js";
import { handlePathsRule } from "../../../src/migration/code-rules/handle-paths.js";
import { testContext } from "./fixture.js";

const IMPORT = 'import { createRelkit, getRelkit as handle } from "relkit";\n';

/** The lines `relkit check` warns about, read from the same text. */
function warnedLines(text: string): number[] {
  const source = parseCodeSource("/project/scripts/seed.ts", text);
  return handleKeyFindings({ source, imports: new Map() }, "/project").map(
    (diagnostic) => diagnostic.line ?? 0,
  );
}

/** Runs the rule on one file, checks a second run keeps it, and returns the result. */
function migrate(text: string, path = "scripts/seed.ts"): string {
  const out = handlePathsRule.apply({ path, text }, testContext()).text;
  expect(handlePathsRule.apply({ path, text: out }, testContext()).text).toBe(out);
  return out;
}

describe("handle-paths", () => {
  test("nests each kind by service and name; a kebab-case word becomes camelCase", () => {
    const before = `${IMPORT}const relkit = await createRelkit(config);
const reply = await relkit.agents["orders.order-support"]({ message });
await relkit.cache["orders.prices"].get(sku);
await handle().buckets["media.assets"].put(key, body);
await relkit.as(session).channels['orders.order_updates'].publish(event);
const scoped = (await createRelkit(config)).as(session);
await scoped.cache["orders.prices"].get(sku);
`;
    expect(warnedLines(before)).toEqual([3, 4, 5, 6, 8]);
    expect(migrate(before)).toBe(`${IMPORT}const relkit = await createRelkit(config);
const reply = await relkit.agents.orders.orderSupport({ message });
await relkit.cache.orders.prices.get(sku);
await handle().buckets.media.assets.put(key, body);
await relkit.as(session).channels.orders.orderUpdates.publish(event);
const scoped = (await createRelkit(config)).as(session);
await scoped.cache.orders.prices.get(sku);
`);
  });

  test("keeps optional chaining", () => {
    expect(migrate(`${IMPORT}await handle()?.cache?.["orders.prices"]?.get(sku);\n`)).toBe(
      `${IMPORT}await handle()?.cache?.orders.prices?.get(sku);\n`,
    );
  });

  test("leaves reads on other receivers, and lists them", () => {
    const text = `${IMPORT}const lru = new Lru();
lru.cache["config.json"];
context.cache["orders.prices"];
`;
    const result = handlePathsRule.apply({ path: "src/a.ts", text }, testContext());
    expect(result.text).toBe(text);
    expect(result.findings.map((finding) => finding.line)).toEqual([3, 4]);
    expect(result.findings[0]!.message).toContain("not known to be the RelKit handle");
    expect(warnedLines(text)).toEqual([]);
    const unimported = 'const relkit = getRelkit();\nrelkit.cache["orders.prices"];\n';
    expect(migrate(unimported)).toBe(unimported);
    expect(warnedLines(unimported)).toEqual([]);
  });

  test("leaves keys with no nested path and other properties alone", () => {
    const text = `${IMPORT}const relkit = handle();
relkit.cache["prices"];
relkit.cache["orders.prices.v2"];
relkit.cache["orders.2fa"];
relkit.cache[key];
relkit.functions["orders.price"];
headers["x.forwarded"];
`;
    expect(migrate(text)).toBe(text);
  });
});
