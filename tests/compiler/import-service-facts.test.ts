/**
 * An application without an import keeps its graph (design D26, task 7.10): the facts pass returns
 * the descriptors it was given, and a service node gains `imported` only from an import's snapshot.
 */
import { expect, test } from "bun:test";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";
import { withImportedServiceFacts } from "../../packages/cli/src/compiler/import-service-facts.ts";
import { serviceNodeData } from "../../packages/cli/src/compiler/normalize-graph-services.ts";
import type {
  NormalizationWork,
  NormalizedDescriptor,
} from "../../packages/cli/src/compiler/normalize-types.ts";

/** An extracted descriptor of a kind, with its metadata. */
const extracted = (kind: string, metadata: object): ExtractedDescriptor =>
  ({
    descriptor: { kind, id: "shop", metadata },
    reference: { module: "src/services/shop/service.ts" },
    source: { file: "src/services/shop/service.ts", line: 1, column: 1 },
  }) as unknown as ExtractedDescriptor;

test("an application without an import is returned as it is", () => {
  const descriptors = [
    extracted("app", { cache: { profiles: { default: {} } } }),
    extracted("service", { functions: ["shop.checkout"] }),
  ];
  expect(withImportedServiceFacts(descriptors)).toBe(descriptors);
});

test("a service node has no imported field unless an import made it", () => {
  const descriptor = { id: "shop", kind: "service" } as unknown as NormalizedDescriptor;
  const work = { descriptors: [] } as unknown as NormalizationWork;
  const facts = { package: "@acme/moyasar", version: "1.2.0", export: "moyasar" };
  expect(serviceNodeData({ imported: facts }, descriptor, work)).not.toHaveProperty("imported");
  expect(
    serviceNodeData({ imported: facts, import: { package: "@acme/moyasar" } }, descriptor, work),
  ).toHaveProperty("imported", facts);
});
