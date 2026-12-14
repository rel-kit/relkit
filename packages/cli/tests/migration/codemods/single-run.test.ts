/**
 * One `relkit migrate --write` run reaches what repeated runs would: the rules run again over
 * their own result until a pass changes nothing, so a rule that plans from other files sees what
 * the rules before it wrote, and a second run finds nothing left to change.
 */
import { describe, expect, test } from "bun:test";
import { applyCodeRules } from "../../../src/migration/code-apply.js";
import { codeRules } from "../../../src/migration/code-rules/index.js";
import { testContext } from "./fixture.js";

const root = "src/services/orders";
const files = {
  [`${root}/service.ts`]: `import { defineService } from "relkit";
import { createOrder } from "./functions/create-order.function.js";
export default defineService({
  functions: { createOrder },
});
`,
  [`${root}/functions/create-order.function.ts`]:
    'import { defineFunction } from "relkit";\nexport const createOrder = defineFunction({ input, output, handler });\n',
  "src/routes/orders/route.ts": `import { defineRoute } from "relkit/routes";
import orders from "../../services/orders/service.js";
export const POST = defineRoute({ target: orders.createOrder });
`,
};

/** Runs every rule over the files and returns the files after the run. */
function run(input: Record<string, string>) {
  const list = Object.entries(input).map(([path, text]) => ({ path, text }));
  const result = applyCodeRules(
    list,
    testContext({ sources: new Map(Object.entries(input)) }),
    codeRules,
  );
  const after = { ...input };
  for (const change of result.changes) after[change.path] = change.after;
  return { after, result };
}

describe("one migrate run", () => {
  test("a second run changes nothing", () => {
    const first = run(files);
    expect(first.result.changes.length).toBeGreaterThan(0);
    expect(first.after[`${root}/service.ts`]).toContain('functions: ["orders.createOrder"]');
    const second = run(first.after);
    expect(second.result.changes).toEqual([]);
  });

  test("keeps each file's original text as the change's before", () => {
    const { result } = run(files);
    for (const change of result.changes) expect(change.before).toBe(files[change.path]);
  });
});
