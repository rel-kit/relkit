/**
 * The generated context registry carries the entry names of the application per kind of feature,
 * so `connection` in a bucket, cache, event, channel or job, and `state` on an agent, is typed by
 * them.
 */
import { expect, it } from "vitest";
import { generateContextRegistry } from "../../src/compiler/context-registry.js";

const application = {
  exportName: "default",
  reference: { module: "relkit.config.ts" },
  descriptor: { kind: "app", id: "app" },
};

it("declares the entry names from the application's descriptor", () => {
  const registry = generateContextRegistry([application] as never, { projectRoot: "/app" });
  expect(registry).toContain(
    'type RelkitApplicationConnections = import("relkit/config").ApplicationConnectionsOf<typeof import("../../relkit.config.js")["default"]>;',
  );
  expect(registry).toContain(
    "    interface ApplicationConnections extends RelkitApplicationConnections {}",
  );
  expect(registry.indexOf("type RelkitApplicationConnections")).toBeLessThan(
    registry.indexOf("declare global {"),
  );
});

it("declares no entry names without an application descriptor", () => {
  const registry = generateContextRegistry([] as never, { projectRoot: "/app" });
  expect(registry).not.toContain("ApplicationConnections");
});
