/** The same-ID check accepts exactly the stored-ID moves its `--accept` list records. */
import { expect, test } from "bun:test";
import { acceptMoves } from "../../scripts/same-ids-accept.ts";
import { compareSnapshots } from "../../scripts/same-ids-snapshot.ts";
import type { SameIdSnapshot } from "../../scripts/same-ids.schemas.ts";

const empty: SameIdSnapshot = {
  ids: [],
  routes: [],
  openapi: [],
  clientNames: [],
  jobs: [],
  entries: [],
  features: [],
  resolved: [],
  channelEvents: [],
  schedules: [],
};

const snapshot = (job: string, task: string): SameIdSnapshot => ({
  ...empty,
  ids: [
    { kind: "job", id: job },
    { kind: "task", id: task },
  ],
  features: [{ kind: "job", id: `job.${job}`, entry: "default" }],
  clientNames: [{ name: "exportOrders", id: job }],
  jobs: [{ id: job, name: "exportOrders" }],
  resolved: [{ feature: `job.${job}`, capability: "job", entry: "default" }],
});

const before = snapshot("orders.export-orders-job", "task.orders.export-orders");
const after = snapshot("orders.exportOrdersJob", "task.orders.exportOrders");
const moved = {
  "orders.export-orders": "orders.exportOrders",
  "orders.export-orders-job": "orders.exportOrdersJob",
};

test("a recorded move of a durable ID is accepted wherever the ID appears", () => {
  expect(compareSnapshots({ before, after, migrated: true }).length).toBeGreaterThan(0);
  expect(compareSnapshots({ before: acceptMoves(before, moved), after, migrated: true })).toEqual(
    [],
  );
});

test("a move the list does not record still fails", () => {
  const partial = acceptMoves(before, { "orders.export-orders": "orders.exportOrders" });
  expect(compareSnapshots({ before: partial, after, migrated: true })).toContain(
    'ids: missing {"kind":"job","id":"orders.export-orders-job"}',
  );
});

test("an ID is renamed only as a whole segment", () => {
  const renamed = acceptMoves(before, { "orders.export": "orders.other" });
  expect(renamed).toEqual(before);
});
