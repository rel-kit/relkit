/** Built-in telemetry: a request's log carries the caller's trace, and its response names it. */
import { expect, test } from "vitest";
import { call, eventually, serverLog } from "./support.js";

test("the function's log is written with the trace of the request", async () => {
  const traceId = crypto.randomUUID().replaceAll("-", "");
  const answer = await call(
    "POST",
    "/totals",
    { quantity: 7 },
    { traceparent: `00-${traceId}-00f067aa0ba902b7-01` },
  );
  expect(answer.body).toEqual({ totalCents: 700 });
  expect(answer.headers.get("x-request-id")).toMatch(/^request/u);
  const line = await eventually(
    async () =>
      serverLog()
        .split("\n")
        .find((entry) => entry.includes(traceId)) ?? "",
    (entry) => entry !== "",
  );
  expect(line).toContain("core.total.calculated");
});
