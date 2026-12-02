/** Schedules: the Postgres backend starts a run for each occurrence of an interval. */
import { expect, test } from "vitest";
import { call, eventually } from "./support.js";

test("an interval schedule keeps starting runs", async () => {
  const count = async () => (await call("GET", "/ticks")).body.count as number;
  const first = await eventually(count, (value) => value > 0, 20_000);
  expect(await eventually(count, (value) => value > first + 1, 20_000)).toBeGreaterThan(first + 1);
}, 45_000);
