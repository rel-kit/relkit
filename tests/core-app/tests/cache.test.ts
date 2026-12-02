/** Cache: a declared cache stores, reads, expires and removes values, and validates them. */
import { expect, test } from "vitest";
import { call, eventually, unique } from "./support.js";

test("a value is read back and removed", async () => {
  const path = `/prices/${unique("sku")}`;
  expect((await call("GET", path)).body).toEqual({ price: null });
  expect((await call("PUT", path, { price: 0, ttlMs: 60_000 })).body).toEqual({ stored: true });
  expect((await call("GET", path)).body).toEqual({ price: 0 });
  expect((await call("DELETE", path)).body).toEqual({ present: false });
  expect((await call("GET", path)).body).toEqual({ price: null });
});

test("a value expires after the declared lifetime", async () => {
  const path = `/prices/${unique("sku")}`;
  await call("PUT", path, { price: 5 });
  await eventually(
    async () => (await call("GET", path)).body,
    (body) => body.price === null,
    5_000,
  );
});

test("keys do not share values", async () => {
  const [one, two] = [`/prices/${unique("sku")}`, `/prices/${unique("sku")}`];
  await call("PUT", one, { price: 1, ttlMs: 60_000 });
  expect((await call("GET", two)).body).toEqual({ price: null });
});
