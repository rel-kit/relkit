import { expect, it } from "@effect/vitest";
import type { ExtractedDescriptor } from "../../src/compiler/discovery/extract.js";
import { generateEventRegistry } from "../../src/compiler/event-registry.js";

it("generates a deterministic event registry with project-relative imports", () => {
  const descriptors = [
    event("orders.updated", "src/events/updated.event.ts", "updated"),
    event("orders.created", "src/events/created.event.ts", "created"),
  ];
  const first = generateEventRegistry(descriptors, { projectRoot: "/workspace/app" });
  const second = generateEventRegistry([...descriptors].reverse(), {
    projectRoot: "/workspace/app",
  });

  expect(second).toBe(first);
  expect(first).toContain(
    'readonly "orders.created": typeof import("../../src/events/created.event.js")["created"]',
  );
  expect(first.indexOf("orders.created")).toBeLessThan(first.indexOf("orders.updated"));
});

it("keys an event by its stored ID, not by the ID it was evaluated with", () => {
  const placed = event("unbound.1f0c", "src/orders/events/placed.event.ts", "placed");
  const text = generateEventRegistry([placed], {
    projectRoot: "/workspace/app",
    identities: new Map([["src/orders/events/placed.event.ts\0placed", "orders.placed"]]),
  });
  expect(text).toContain('readonly "orders.placed": typeof import(');
  expect(text).not.toContain("unbound");
});

function event(id: string, module: string, exportName: string): ExtractedDescriptor {
  return {
    descriptor: { kind: "event", id },
    reference: { kind: "event", descriptorId: id, module, exportName },
    source: { file: module, line: 1, column: 1 },
    exportName,
    exportKind: "named",
  } as ExtractedDescriptor;
}
