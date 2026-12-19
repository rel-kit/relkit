/**
 * How `relkit service diff` groups the differences of two contracts (design D28): new required
 * requirements, variables, props and hooks, changed hook and prop schemas, and removed members the
 * application names are acted on; removed entities and fields are acted on in an application only;
 * everything else is a removal or an addition.
 */
import { expect, test } from "bun:test";
import type { ExportContract } from "relkit/services";
import { diffContracts } from "../../packages/cli/src/imports/contract-diff.ts";

const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
});

const field = (name: string) => ({
  name,
  kind: "string",
  nullable: false,
  unique: false,
  primary: false,
  index: false,
  column: name,
});

const hook = (required: boolean, output: unknown = { type: "string" }) => ({
  description: "",
  required,
  input: object({ orderId: { type: "string" } }),
  output,
});

const base: ExportContract = {
  formatVersion: 1,
  package: { name: "@acme/moyasar", version: "1.0.0" },
  relkit: "1.0.0",
  service: "moyasar",
  description: null,
  members: { function: [{ name: "moyasar.refund", exposure: "public" }], event: [] },
  requirements: [{ kind: "cache", labels: ["default"] }],
  drivers: ["sqlite", "postgres"],
  env: [
    { name: "MOYASAR_MODE", type: "string", sensitive: false, required: false, default: "test" },
  ],
  props: object({ currency: { type: "string", default: "SAR" }, sandbox: { type: "boolean" } }),
  hooks: { findRefund: hook(false), receiptNote: hook(false) },
  entities: [
    {
      name: "Payment",
      table: "payments",
      key: "payments",
      fields: [field("id"), field("amount")],
      indexes: [],
      uniques: [],
      relations: [],
    },
  ],
  middleware: [],
  mounts: [],
  siblings: [],
  messages: {},
};

const next: ExportContract = {
  ...base,
  members: { function: [], event: [{ name: "moyasar.paid" }] },
  requirements: [
    { kind: "cache", labels: ["default"] },
    { kind: "storage", labels: ["receipts"] },
  ],
  drivers: ["sqlite"],
  env: [
    { name: "MOYASAR_MODE", type: "literal", sensitive: false, required: false },
    { name: "MOYASAR_REGION", type: "string", sensitive: false, required: true },
    { name: "MOYASAR_TIMEOUT", type: "number", sensitive: false, required: false },
  ],
  props: object(
    { currency: { type: "string", enum: ["SAR"] }, sandbox: { type: "boolean" }, shop: {} },
    ["shop", "sandbox"],
  ),
  hooks: { findRefund: hook(true), getCustomer: hook(true), notes: hook(false) },
  entities: [{ ...base.entities[0]!, fields: [field("id"), field("currency")] }],
  siblings: ["ledger"],
};

test("an application acts on what it must change and lists the rest", () => {
  const diff = diffContracts(base, next, {
    usedBy: (name) => (name === "moyasar.refund" ? ["orders.refundOrder"] : []),
    entitiesInUse: true,
  });
  expect(diff).toEqual({
    actOn: [
      { kind: "field", name: "Payment.amount", note: "removed" },
      { kind: "function", name: "refund", note: "removed", usedBy: ["orders.refundOrder"] },
      { kind: "hook", name: "findRefund", note: "now required" },
      { kind: "hook", name: "getCustomer", note: "new, required" },
      { kind: "prop", name: "currency", note: "schema changed" },
      { kind: "prop", name: "sandbox", note: "now required" },
      { kind: "prop", name: "shop", note: "new, required" },
      { kind: "requirement", name: "storage receipts", note: "new" },
      { kind: "sibling", name: "ledger", note: "new" },
      { kind: "variable", name: "MOYASAR_MODE", note: "kind string → literal" },
      { kind: "variable", name: "MOYASAR_REGION", note: "new, required" },
    ],
    removed: [
      { kind: "driver", name: "postgres" },
      { kind: "hook", name: "receiptNote" },
    ],
    added: [
      { kind: "event", name: "paid" },
      { kind: "field", name: "Payment.currency" },
      { kind: "hook", name: "notes" },
      { kind: "variable", name: "MOYASAR_TIMEOUT" },
    ],
  });
});

test("a package lists removed members and fields under Removed", () => {
  const diff = diffContracts(base, next, { usedBy: () => [], entitiesInUse: false });
  expect(diff.removed).toEqual([
    { kind: "driver", name: "postgres" },
    { kind: "field", name: "Payment.amount" },
    { kind: "function", name: "refund" },
    { kind: "hook", name: "receiptNote" },
  ]);
});

test("a changed hook schema and a removed entity are acted on", () => {
  const changed = {
    ...base,
    hooks: { ...base.hooks, receiptNote: hook(false, { type: "number" }) },
  };
  const diff = diffContracts(
    base,
    { ...changed, entities: [] },
    {
      usedBy: () => [],
      entitiesInUse: true,
    },
  );
  expect(diff.actOn).toEqual([
    { kind: "entity", name: "Payment", note: "removed" },
    { kind: "hook", name: "receiptNote", note: "schema changed" },
  ]);
});

test("a service only one version has is added or acted on whole", () => {
  const usage = { usedBy: () => [], entitiesInUse: true };
  expect(diffContracts(undefined, base, usage).added).toEqual([
    { kind: "service", name: "moyasar" },
  ]);
  expect(diffContracts(base, undefined, usage).actOn).toEqual([
    { kind: "service", name: "moyasar" },
  ]);
});
