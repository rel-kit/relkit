/**
 * `Relkit.Names` in `context-registry.d.ts` (design D4): one sorted interface per kind keyed by name,
 * plus `PublicFunctions`; the ID-keyed interfaces stay.
 */
import { describe, expect, test } from "bun:test";
import {
  generateContextRegistry,
  publicFunctionKeys,
  resolvedIdentities,
} from "../../packages/cli/src/compiler/index.ts";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";
import { file, service } from "./name-form-harness.ts";

const root = "src/services/orders";
const descriptors = [
  file("function", `${root}/functions/create-order.function.ts`, "createOrder"),
  file("cache", `${root}/cache/prices.cache.ts`, "prices"),
  file("event", `${root}/events/order-created.event.ts`, "orderCreated"),
  file("bucket", `${root}/buckets/invoices.bucket.ts`, "invoices"),
  file("channel", `${root}/channels/updates.channel.ts`, "updates"),
  file("task", `${root}/tasks/export-orders.task.ts`, "exportOrders"),
  file("error", `${root}/errors/not-found.error.ts`, "notFound"),
  file("constants", `${root}/constants/limits.constants.ts`, "limits"),
  file("prompt", `${root}/prompts/support.prompt.ts`, "support"),
  file("tool", `${root}/tools/lookup.tool.ts`, "lookup"),
  file("email", `${root}/emails/receipt.email.ts`, "receipt"),
  file("job", `${root}/jobs/nightly.job.ts`, "nightly", "orders.nightly"),
];

/** Normalizes the descriptors and renders the registry as `relkit check` does. */
function registry(extracted: readonly ExtractedDescriptor[], publicIds: readonly string[] = []) {
  const normalization = normalizeCompilation({ extracted, projectRoot: "/workspace/app" });
  const exposed = normalization.descriptors.map((descriptor) =>
    publicIds.includes(descriptor.id) ? { ...descriptor, exposure: "public" } : descriptor,
  );
  return generateContextRegistry(extracted, {
    projectRoot: "/workspace/app",
    identities: resolvedIdentities(normalization.descriptors),
    publicFunctions: publicFunctionKeys(exposed),
  });
}

const namesBlock = (text: string) => text.slice(text.indexOf("namespace Names {"));
const section = (text: string, title: string) => {
  const block = namesBlock(text);
  const start = block.indexOf(`interface ${title} {`);
  return block.slice(start, block.indexOf("}", start));
};

describe("Relkit.Names", () => {
  test("lists every kind by name and the public functions; ID-keyed interfaces stay", () => {
    const text = registry([service(false, []), ...descriptors], ["orders.createOrder"]);
    const expected: Record<string, string> = {
      Functions: "orders.createOrder",
      Caches: "orders.prices",
      Events: "orders.orderCreated",
      Buckets: "orders.invoices",
      Channels: "orders.updates",
      Tasks: "orders.exportOrders",
      Errors: "orders.notFound",
      Constants: "orders.limits",
      Prompts: "orders.support",
      Tools: "orders.lookup",
      Emails: "orders.receipt",
      Jobs: "orders.nightly",
      Services: "orders",
      PublicFunctions: "orders.createOrder",
    };
    for (const [title, name] of Object.entries(expected))
      expect(section(text, title)).toContain(`readonly ${JSON.stringify(name)}: typeof import(`);
    expect(section(text, "Functions")).toContain('/create-order.function.js")["createOrder"]');
    expect(text).toContain("    interface HandleCaches {");
    expect(text).toContain("    interface TaskRegistry {");
  });

  test("each handle key by stored ID is deprecated for its nested path (design D13)", () => {
    const text = registry([service(false, []), ...descriptors]);
    const block = text.slice(text.indexOf("interface HandleCaches {"));
    expect(block).toMatch(
      /\/\*\* @deprecated Read it by service and name: relkit\.cache\.orders\.prices\. \*\/\n {4}readonly "orders\.prices": /,
    );
    expect(text).toContain("relkit.buckets.orders.invoices. */");
    expect(text).toContain("relkit.channels.orders.updates. */");
    expect(namesBlock(text)).not.toContain("@deprecated");
  });

  test("Databases names the default database `database` and every other by its service", () => {
    const database = (path: string, binding: string, isDefault: boolean) => {
      const entry = file("constants", path, binding);
      const id = binding;
      return {
        ...entry,
        descriptor: {
          kind: "service",
          id,
          ref: { kind: "service", id },
          metadata: { capability: { kind: "database", ...(isDefault ? { default: true } : {}) } },
        },
      } as never as ExtractedDescriptor;
    };
    const text = registry([
      database("src/services/main/service.ts", "main", true),
      database("src/services/analytics/service.ts", "analytics", false),
    ]);
    const databases = section(text, "Databases");
    expect(databases).toContain('readonly "database": typeof import(');
    expect(databases).toContain('/main/service.js")["main"]');
    expect(databases).toContain('readonly "analytics": typeof import(');
    expect(databases).toContain('readonly "main": typeof import(');
  });

  test("a second run writes the same bytes", () => {
    const extracted = [service(false, []), ...descriptors];
    expect(registry(extracted)).toBe(registry(extracted));
  });

  test("a deleted descriptor's name is gone", () => {
    const without = descriptors.filter(({ exportName }) => exportName !== "prices");
    expect(namesBlock(registry([service(false, []), ...without]))).not.toContain("orders.prices");
  });

  test("a private function is not in PublicFunctions", () => {
    const text = registry([service(false, []), ...descriptors]);
    expect(section(text, "Functions")).toContain("orders.createOrder");
    expect(section(text, "PublicFunctions")).not.toContain("orders.createOrder");
  });

  test("Listed holds what each list service lists, as names only", () => {
    const listed = {
      ...service(false, []),
      descriptor: {
        ...service(false, []).descriptor,
        metadata: { functions: ["orders.createOrder"], tasks: [] },
      },
    } as ExtractedDescriptor;
    expect(section(registry([listed, ...descriptors]), "Listed")).toContain(
      '"orders": { readonly functions: "orders.createOrder"; readonly tasks: never',
    );
    expect(section(registry([service(true, descriptors), ...descriptors]), "Listed")).not.toContain(
      '"orders"',
    );
  });
});
