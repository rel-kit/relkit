/** Checks the walkthrough helpers: step timing and the result files the metrics report reads. */
import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMetricsReport } from "../../scripts/metrics.ts";
import { Stopwatch, writeWalkthroughResult } from "../../scripts/walkthrough/support.ts";

test("a walkthrough result written to disk feeds the metrics report", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relkit-walkthrough-"));
  try {
    const clock = new Stopwatch();
    clock.lap("create");
    const result = await writeWalkthroughResult(join(directory, "nested/result.json"), {
      kind: "create-to-first-route",
      outcome: "passed",
      seconds: 95,
      steps: clock.steps,
      note: "test",
    });
    expect(JSON.parse(await readFile(join(directory, "nested/result.json"), "utf8"))).toEqual(
      result,
    );
    const metric = buildMetricsReport(directory, new Date().toISOString(), undefined).metrics.find(
      ({ id }) => id === "time-to-first-route",
    );
    expect(metric).toMatchObject({ value: "1 min 35 s", status: "met", numeric: 95 });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a walkthrough that ran only against the stub has no timing", async () => {
  const directory = await mkdtemp(join(tmpdir(), "relkit-walkthrough-"));
  try {
    await writeWalkthroughResult(join(directory, "first-route.json"), {
      kind: "create-to-first-route",
      outcome: "stubbed",
      seconds: null,
      steps: [],
      note: "No live run.",
    });
    const metric = buildMetricsReport(directory, new Date().toISOString(), undefined).metrics.find(
      ({ id }) => id === "time-to-first-route",
    );
    expect(metric).toMatchObject({ status: "no-data", value: "no data" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
