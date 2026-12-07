/** Jobs: the Postgres backend accepts a durable run, executes it and retries a failed attempt. */
import { expect, test } from "vitest";
import { call, eventually, unique } from "./support.js";

const report = async (name: string) => (await call("GET", `/reports/${name}`)).body;

test("an accepted run is executed after the answer", async () => {
  const name = unique("report");
  const accepted = await call("POST", "/reports", { name, lines: ["a", "b"], flaky: false });
  expect(accepted.status).toBe(202);
  expect(typeof accepted.body.runId).toBe("string");
  expect(
    await eventually(
      () => report(name),
      (value) => value.counted !== null,
    ),
  ).toEqual({ attempts: 1, counted: 2 });
});

test("a raw route handler triggers the job itself", async () => {
  const name = unique("direct");
  const accepted = await call("POST", "/reports/direct", { name, lines: ["a"], flaky: false });
  expect(accepted.status).toBe(202);
  expect(typeof accepted.body.runId).toBe("string");
  expect(
    await eventually(
      () => report(name),
      (value) => value.counted !== null,
    ),
  ).toEqual({ attempts: 1, counted: 1 });
});

test("a failed attempt is retried", async () => {
  const name = unique("flaky");
  await call("POST", "/reports", { name, lines: ["a"], flaky: true });
  expect(
    await eventually(
      () => report(name),
      (value) => value.counted !== null,
      30_000,
    ),
  ).toEqual({ attempts: 2, counted: 1 });
}, 40_000);
