/**
 * `RELKIT_NAME_COLLISION` (design D4): two IDs of one kind with one name. Both sources are named,
 * neither is in `Relkit.Names`, both keep their IDs, and `check.nameCollision` sets the level.
 */
import { describe, expect, test } from "bun:test";
import {
  generateContextRegistry,
  normalizeCompilation,
  resolvedIdentities,
} from "../../packages/cli/src/compiler/index.ts";
import { applyCheckLevels } from "../../packages/cli/src/compiler/check-levels.ts";
import { defaultCheckLevels } from "../../packages/cli/src/compiler/config-loader-optional.ts";
import { nameCollisionDiagnostics } from "../../packages/cli/src/compiler/name-checks.ts";
import { file, service } from "./name-form-harness.ts";

const root = "src/services/orders";
const kebab = file(
  "cache",
  `${root}/cache/rate-limits.cache.ts`,
  "rateLimits",
  "orders.rate-limits",
);
const camel = file("cache", `${root}/cache/limits.cache.ts`, "limits", "orders.rateLimits");
const createOrder = file("function", `${root}/functions/create-order.function.ts`, "createOrder");
const extracted = [service(true, [createOrder]), createOrder, kebab, camel];
const normalization = normalizeCompilation({ extracted, projectRoot: "/workspace/app" });
const identities = resolvedIdentities(normalization.descriptors);
const found = nameCollisionDiagnostics(extracted, identities);

describe("RELKIT_NAME_COLLISION", () => {
  test("names both sources at each descriptor; both keep their IDs", () => {
    expect(found.map(({ descriptorId, file }) => [descriptorId, file])).toEqual([
      ["orders.rate-limits", `${root}/cache/rate-limits.cache.ts`],
      ["orders.rateLimits", `${root}/cache/limits.cache.ts`],
    ]);
    expect(found[0]!.message).toContain(`orders.rateLimits (${root}/cache/limits.cache.ts)`);
    expect(found[1]!.message).toContain(`orders.rate-limits (${root}/cache/rate-limits.cache.ts)`);
    const ids = normalization.descriptors.map(({ id }) => id);
    expect(ids).toContain("orders.rate-limits");
    expect(ids).toContain("orders.rateLimits");
  });

  test("neither is in Relkit.Names; the ID-keyed registry keeps both", () => {
    const text = generateContextRegistry(extracted, { projectRoot: "/workspace/app", identities });
    const names = text.slice(text.indexOf("namespace Names {"));
    expect(names).not.toContain('"orders.rateLimits"');
    expect(text.slice(0, text.indexOf("namespace Names {"))).toContain('"orders.rate-limits"');
  });

  test('is a warning at "warn" and an error at "error"', () => {
    const at = (level: "warn" | "error") =>
      applyCheckLevels(found, {
        unusedErrors: false,
        levels: { ...defaultCheckLevels(), nameCollision: level },
      }).map(({ severity }) => severity);
    expect(applyCheckLevels(found, undefined).map(({ severity }) => severity)).toEqual([
      "warning",
      "warning",
    ]);
    expect(at("warn")).toEqual(["warning", "warning"]);
    expect(at("error")).toEqual(["error", "error"]);
  });

  test("an ID that is another's service clashes; neither is in Relkit.Names", () => {
    const plain = file("cache", `${root}/cache/orders.cache.ts`, "ordersCache", "orders");
    const prices = file("cache", `${root}/cache/prices.cache.ts`, "prices", "orders.prices");
    const stock = file("cache", `${root}/cache/stock.cache.ts`, "stock", "orders.stock");
    const all = [service(true, [createOrder]), createOrder, plain, prices, stock];
    const ids = resolvedIdentities(
      normalizeCompilation({ extracted: all, projectRoot: "/workspace/app" }).descriptors,
    );
    const clash = nameCollisionDiagnostics(all, ids);
    expect(clash.map(({ descriptorId }) => descriptorId).sort()).toEqual([
      "orders",
      "orders.prices",
      "orders.stock",
    ]);
    expect(clash[0]!.message).toContain("one's name is the other's service");
    const text = generateContextRegistry(all, { projectRoot: "/workspace/app", identities: ids });
    expect(text.slice(text.indexOf("namespace Names {"))).not.toContain('"orders.prices"');
  });
});
