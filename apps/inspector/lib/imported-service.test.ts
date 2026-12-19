/**
 * The service page of an imported service and a service's own middleware (design D26, task 7.10),
 * read from a graph as the bridge sends it: the scenarios of the `development-inspector` delta.
 */
import { expect, test } from "bun:test";
import type { InspectorGraph } from "./api-types";
import { databaseServices } from "./database-services";
import { normalizeGraphResponse } from "./graph-model";
import { databaseTables } from "./graph-node-meta-capability";
import { importedService, ownedMiddleware } from "./imported-service";

const imported = {
  package: "relkit-moyasar",
  version: "1.2.0",
  export: "moyasar",
  bindings: [
    { kind: "cache", label: "default", entry: "requests" },
    { kind: "storage", label: "default", entry: "receipts" },
    { kind: "database", label: "default", entry: "database" },
  ],
  variables: ["MOYASAR_SECRET_KEY"],
  hooks: [
    { word: "describePayment", required: false, implemented: false },
    { word: "getCustomer", required: true, implemented: true },
  ],
  props: { currency: "SAR" },
};

const entity = (name: string, owner?: object) => ({
  name,
  entity: name,
  table: name,
  fields: [{ name: "id", kind: "number", unique: false, primary: true }],
  methods: [],
  ...(owner === undefined ? {} : { imported: owner }),
});

const nodes = [
  { kind: "service", id: "payments", imported },
  { kind: "service", id: "analytics" },
  { kind: "service", id: "shop" },
  { kind: "middleware", id: "analytics.track", path: "", domainId: "analytics" },
  { kind: "middleware", id: "payments.verifySignature", path: "", domainId: "payments" },
  {
    kind: "middleware",
    id: "payments-mount",
    path: "/payments/*",
    target: "payments.verifySignature",
  },
  { kind: "middleware", id: "global-mount", path: "*", target: "payments.verifySignature" },
  { kind: "middleware", id: "logging", path: "*" },
  {
    kind: "service",
    id: "database",
    capability: {
      kind: "database",
      entities: [
        entity("customers"),
        entity("paymentsPayments", { service: "payments", package: "relkit-moyasar" }),
      ],
    },
  },
];

const graph = normalizeGraphResponse({
  protocol: "relkit.inspector",
  version: 1,
  generationId: "generation-one",
  graphHash: "sha256:fixture",
  graph: { appId: "shop", nodes, edges: [] },
} as unknown as InspectorGraph);

const node = (id: string) => graph.nodes.find((entry) => entry.id === id);

test("the page of an imported service shows its package, export and bindings", () => {
  const view = importedService(node("payments"));
  expect(view?.source).toBe("relkit-moyasar@1.2.0");
  expect(view?.export).toBe("moyasar");
  expect(view?.bindings).toEqual(["cache → requests", "storage → receipts", "database → database"]);
  expect(view?.variables).toEqual(["MOYASAR_SECRET_KEY"]);
  expect(view?.props).toEqual({ currency: "SAR" });
  // A service the application wrote has no import facts.
  expect(importedService(node("shop"))).toBeUndefined();
});

test("a hook the import does not implement is listed as default", () => {
  expect(importedService(node("payments"))?.hooks).toEqual([
    { word: "describePayment", by: "default" },
    { word: "getCustomer", by: "app" },
  ]);
});

test("an imported entity is read-only and names the import that owns it", () => {
  const entities = databaseServices(nodes)[0]?.entities ?? [];
  expect(entities.find((entry) => entry.repository === "paymentsPayments")?.owner).toEqual({
    service: "payments",
    package: "relkit-moyasar",
  });
  expect(entities.find((entry) => entry.repository === "customers")).not.toHaveProperty("owner");
  const tables = databaseTables(node("database")!);
  expect(tables.find((table) => table.name === "paymentsPayments")?.owner?.service).toBe(
    "payments",
  );
});

test("a service's own middleware lists the paths that mount it, or none", () => {
  expect(ownedMiddleware(graph, "analytics")).toEqual([{ id: "analytics.track", mounts: [] }]);
  expect(ownedMiddleware(graph, "payments")).toEqual([
    { id: "payments.verifySignature", mounts: ["*", "/payments/*"] },
  ]);
  expect(ownedMiddleware(graph, "shop")).toEqual([]);
});
