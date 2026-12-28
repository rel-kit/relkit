import { describe, expect, test } from "bun:test";
import { DEFAULT_LIMITS, markdownOf, verdictOf, type Sample } from "../soak/verdict.ts";

/** Load samples whose memory follows `rssAt`. */
const run = (rssAt: (index: number) => number, rest: Partial<Sample> = {}): Sample[] =>
  Array.from({ length: 50 }, (_, index) => ({
    atSeconds: index * 10,
    phase: "load" as const,
    rssMb: rssAt(index),
    fds: 40,
    connections: 4,
    ok: 100,
    failed: 0,
    p95Ms: 12,
    ...rest,
  }));

const judge = (samples: readonly Sample[], more: object = {}) =>
  verdictOf({ samples, wakes: [], limits: DEFAULT_LIMITS, ...more });

describe("the verdict of a soak run", () => {
  test("passes while memory moves around one level", () => {
    const verdict = judge(run((index) => 200 + (index % 5)));
    expect(verdict).toMatchObject({ passed: true, failures: [] });
    expect(verdict.requests).toEqual({ ok: 5_000, failed: 0 });
  });

  test("fails when memory keeps growing, though no request fails", () => {
    const verdict = judge(run((index) => 200 + index * 3));
    expect(verdict.passed).toBe(false);
    expect(verdict.failures.join()).toContain("Memory grew");
  });

  test("allows a small server its fixed growth", () => {
    expect(judge(run((index) => 40 + index * 0.5)).passed).toBe(true);
  });

  test("leaves the warm-up and the idle pauses out of the comparison", () => {
    const warmUp = run(() => 20).map((sample) => ({ ...sample, phase: "warm-up" as const }));
    expect(judge([...warmUp, ...run(() => 200)]).passed).toBe(true);
  });

  test("fails on failed requests, growing connections and open files", () => {
    expect(judge(run(() => 200, { failed: 1 })).failures.join()).toContain("requests failed");
    const growing = run(() => 200).map((sample, index) => ({
      ...sample,
      connections: 4 + index,
      fds: 40 + index * 4,
    }));
    const failures = judge(growing).failures.join();
    expect(failures).toContain("Database connections grew");
    expect(failures).toContain("Open files grew");
  });

  test("fails when the server stopped or did not answer after a pause", () => {
    expect(
      judge(
        run(() => 200),
        { stopped: "out of memory" },
      ).failures[0],
    ).toContain("out of memory");
    const asleep = judge(
      run(() => 200),
      { wakes: [{ atSeconds: 900, recoveredInMs: null }] },
    );
    expect(asleep.failures).toEqual(["No request succeeded after the idle pause at 900 s."]);
  });

  test("does not compare a run that is too short", () => {
    expect(judge(run(() => 200).slice(0, 5)).passed).toBe(false);
  });

  test("writes the verdict and a bounded table", () => {
    const samples = run((index) => 200 + index * 3);
    const markdown = markdownOf("Soak", judge(samples), samples);
    expect(markdown).toContain("## Soak: failed");
    expect(markdown.split("\n").filter((line) => line.startsWith("| ")).length).toBeLessThan(45);
  });
});
