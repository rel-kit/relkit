/**
 * Verifies the `--timings` collector and report: observed CLI operations become stage lines in the
 * order they ran, nested stages print under their parent, the top-level lines and "outside stages"
 * add up to the total, the JSON form parses, spans another process reported nest where they ran,
 * a provider's readiness duration is a line naming its configuration entry, a span closes when its
 * operation fails or is interrupted, and nothing is recorded once the report is printed. The test
 * clock moves only when a step adjusts it, so every duration is exact.
 */
import { expect, it } from "@effect/vitest";
import { Clock, Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";
import { observeCli } from "../../src/cli-runtime.js";
import { providerReadinessOf } from "../../src/supervisor/verification-metadata.js";
import { makeTimingsRecorder } from "../../src/timings/timings-recorder.js";
import {
  formatTimingsJson,
  formatTimingsTable,
  timingsReport,
} from "../../src/timings/timings-report.js";
import {
  CliTimings,
  recordReportedSpans,
  recordSequenceEndingNow,
} from "../../src/timings/timings.service.js";
import type { TimingsRecorder } from "../../src/timings/timings.types.js";

/** Moves the test clock. */
const advance = (ms: number) => TestClock.adjust(ms);

/** A recorder measuring from the test clock's zero. */
const recorderOf = (format: "table" | "json" = "table") =>
  makeTimingsRecorder({ format, origin: 0 });

/** The report as of the test clock's current time. */
const reportOf = (recorder: TimingsRecorder) =>
  Effect.map(Clock.currentTimeMillis, (now) => timingsReport(recorder.spans(), now));

it.effect("lists the stages in the order they ran, nested under their parent", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    yield* advance(40);
    yield* observeCli(
      "project.check",
      Effect.gen(function* () {
        yield* observeCli("project.readConfig", advance(10));
        yield* observeCli("project.evaluate", advance(300), () => ({ files: 12 }));
        yield* observeCli("project.normalize", advance(90));
        yield* observeCli("cleanup.snapshot", advance(1));
      }),
    ).pipe(Effect.provideService(CliTimings, recorder));
    yield* advance(5);
    const report = yield* reportOf(recorder);
    expect(report.stages.map((stage) => [stage.name, stage.depth, stage.duration])).toEqual([
      ["cli.load", 0, 40],
      ["project.check", 0, 401],
      ["project.readConfig", 1, 10],
      ["project.evaluate", 1, 300],
      ["project.normalize", 1, 90],
    ]);
    expect(report.stages[3]?.detail).toBe("12 files");
  }),
);

it.effect("adds the top-level stages and the time outside them up to the total", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    yield* advance(25);
    yield* observeCli("command.parse", advance(12)).pipe(
      Effect.provideService(CliTimings, recorder),
    );
    yield* advance(7);
    yield* observeCli("project.check", advance(200)).pipe(
      Effect.provideService(CliTimings, recorder),
    );
    yield* advance(3);
    const report = yield* reportOf(recorder);
    const topLevel = report.stages.filter((stage) => stage.depth === 0);
    expect(topLevel.reduce((sum, stage) => sum + stage.duration, 0) + report.outside).toBe(
      report.total,
    );
    expect(report.outside).toBe(10);
    const table = formatTimingsTable(report);
    expect(table[0]).toBe("timings");
    expect(table.at(-2)).toMatch(/^ {2}outside stages +10 ms$/);
    expect(table.at(-1)).toMatch(/^ {2}total +247 ms$/);
  }),
);

it.effect("writes one JSON document that lists every stage with its name and duration", () =>
  Effect.gen(function* () {
    const recorder = recorderOf("json");
    yield* observeCli("compiler.typecheck", advance(120)).pipe(
      Effect.provideService(CliTimings, recorder),
    );
    const parsed = JSON.parse(formatTimingsJson(yield* reportOf(recorder)));
    expect(parsed.timings.total).toBe(120);
    expect(parsed.timings.stages).toEqual([
      { name: "compiler.typecheck", label: "type-check", start: 0, duration: 120, depth: 0 },
    ]);
  }),
);

it.effect("nests spans another process reported under the stage that waited for them", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    yield* observeCli(
      "dev.compiler.check",
      Effect.gen(function* () {
        yield* advance(500);
        yield* recordReportedSpans([
          { id: 1, name: "project.check", start: 50, duration: 400 },
          { id: 2, name: "project.evaluate", start: 60, duration: 250, parent: 1 },
        ]);
      }),
    ).pipe(Effect.provideService(CliTimings, recorder));
    const lines = (yield* reportOf(recorder)).stages;
    expect(lines.map((stage) => [stage.name, stage.depth])).toEqual([
      ["dev.compiler.check", 0],
      ["project.check", 1],
      ["project.evaluate", 2],
    ]);
  }),
);

it.effect("prints one line per provider entry the readiness response lists", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    const readiness = providerReadinessOf({
      status: "ready",
      providerReadiness: [{ entry: "cache.default", durationMs: 2_000 }],
    });
    yield* observeCli(
      "dev.candidate.verify",
      Effect.gen(function* () {
        yield* advance(2_100);
        yield* recordSequenceEndingNow(
          readiness.map(({ entry, durationMs }) => ({
            name: "provider.ready",
            duration: durationMs,
            detail: entry,
          })),
        );
      }),
    ).pipe(Effect.provideService(CliTimings, recorder));
    const table = formatTimingsTable(yield* reportOf(recorder));
    expect(table).toContainEqual(
      expect.stringMatching(/^ {4}provider ready \(cache\.default\) +2000 ms$/),
    );
  }),
);

it.effect("closes a span when its operation fails", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    const failed = yield* observeCli(
      "project.evaluate",
      Effect.andThen(advance(30), Effect.fail("broken")),
    ).pipe(Effect.provideService(CliTimings, recorder), Effect.flip);
    expect(failed).toBe("broken");
    expect(recorder.spans().map((span) => [span.name, span.duration])).toEqual([
      ["project.evaluate", 30],
    ]);
  }),
);

it.effect("closes a span when its operation is interrupted", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    const fiber = yield* observeCli("dev.candidate.verify", Effect.never).pipe(
      Effect.provideService(CliTimings, recorder),
      Effect.forkChild,
    );
    yield* advance(75);
    yield* Fiber.interrupt(fiber);
    expect(recorder.spans().map((span) => [span.name, span.duration])).toEqual([
      ["dev.candidate.verify", 75],
    ]);
  }),
);

it.effect("records nothing once the report is printed", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    yield* observeCli("project.check", advance(10)).pipe(
      Effect.provideService(CliTimings, recorder),
    );
    expect(recorder.claimReport()).toBe(true);
    yield* Effect.gen(function* () {
      yield* observeCli("dev.compiler.check", advance(10));
      yield* recordReportedSpans([{ name: "project.check", duration: 5 }]);
      yield* recordSequenceEndingNow([{ name: "provider.ready", duration: 5 }]);
    }).pipe(Effect.provideService(CliTimings, recorder));
    expect(recorder.spans().map((span) => span.name)).toEqual(["project.check"]);
  }),
);

it.effect("records nothing without a recorder", () =>
  Effect.gen(function* () {
    const recorder = recorderOf();
    yield* observeCli("project.check", advance(10));
    expect(recorder.spans()).toEqual([]);
  }),
);
