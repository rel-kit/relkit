/**
 * Connects observed CLI operations to the `--timings` recorder. The recorder is an ambient
 * reference whose default is "no timings", so `observeCli` costs one context read when the option
 * is absent and no command needs a new requirement. The current span is a second reference that
 * each timed operation sets for its children, which gives every span its parent across fibers.
 * Once the report is printed the recorder counts as absent, so a long `relkit dev` session stops
 * recording at its first readiness.
 */
import { Array, Clock, Context, Effect, pipe } from "effect";
import type { ReportedSpan, StageDuration, TimingsRecorder } from "./timings.types.js";

/** The invocation's recorder; undefined, the safe default, records nothing. */
export const CliTimings = Context.Reference<TimingsRecorder | undefined>("relkit/cli/Timings", {
  defaultValue: () => undefined,
});

/** The innermost open timed span of the running fiber, absent at the top of an invocation. */
export const CurrentTimingSpan = Context.Reference<number | undefined>(
  "relkit/cli/CurrentTimingSpan",
  { defaultValue: () => undefined },
);

/** The recorder while it still records: absent without `--timings` and after the report. */
export const activeTimings: Effect.Effect<TimingsRecorder | undefined> = Effect.map(
  CliTimings,
  (recorder) => (recorder === undefined || recorder.reported() ? undefined : recorder),
);

/**
 * Reads the time since the recorder's origin from the Effect clock.
 * @param recorder - Recorder whose origin the time is measured from.
 * @returns Milliseconds since the origin.
 */
function elapsed(recorder: TimingsRecorder): Effect.Effect<number> {
  return Effect.map(Clock.currentTimeMillis, (now) => now - recorder.origin);
}

/**
 * Records one operation as a span when timings were asked for, and runs it unchanged otherwise.
 * @typeParam A - Success value.
 * @typeParam E - Typed failure.
 * @typeParam R - Required services.
 * @param operation - Bounded operation label.
 * @param effect - Lazy operation.
 * @param workload - Bounded work counts, printed beside the stage, such as `412 files`.
 * @returns The same effect; with a recorder, its span closes on success, failure and interruption.
 */
export function timedOperation<A, E, R>(
  operation: string,
  effect: Effect.Effect<A, E, R>,
  workload: () => Readonly<Record<string, number>> = () => ({}),
): Effect.Effect<A, E, R> {
  return Effect.gen(function* () {
    const recorder = yield* activeTimings;
    if (recorder === undefined) return yield* effect;

    const parent = yield* CurrentTimingSpan;
    const at = yield* elapsed(recorder);
    const span = recorder.open({ name: operation, parent, detail: workloadDetail(workload()), at });
    return yield* effect.pipe(
      Effect.provideService(CurrentTimingSpan, span),
      Effect.ensuring(
        Effect.flatMap(elapsed(recorder), (end) => Effect.sync(() => recorder.close(span, end))),
      ),
    );
  });
}

/**
 * Adds finished spans another process or a reply reported, under the current span.
 * @param spans - Reported spans, with their own ids and parents when they nest.
 * @returns Nothing; without a recording recorder it does nothing.
 */
export function recordReportedSpans(spans: readonly ReportedSpan[]): Effect.Effect<void> {
  return Effect.gen(function* () {
    const recorder = yield* activeTimings;
    if (recorder === undefined || Array.isReadonlyArrayEmpty(spans)) return;

    const parent = yield* CurrentTimingSpan;
    const at = yield* elapsed(recorder);
    recorder.add(spans, { parent, at });
  });
}

/**
 * Adds one finished span that ran outside the recorder's fibers, under the current span.
 * @param name - Operation label.
 * @param start - Start in epoch milliseconds.
 * @param duration - Milliseconds.
 * @returns Nothing; without a recording recorder it does nothing.
 */
export function recordSpanAt(name: string, start: number, duration: number): Effect.Effect<void> {
  return Effect.gen(function* () {
    const recorder = yield* activeTimings;
    if (recorder === undefined) return;

    yield* recordReportedSpans([{ name, duration, start: start - recorder.origin }]);
  });
}

/**
 * Adds spans another process ran one after the other, the last of them ending now.
 * @param spans - Names, durations and details in the order they ran.
 * @returns Nothing; without a recording recorder it does nothing.
 */
export function recordSequenceEndingNow(spans: readonly StageDuration[]): Effect.Effect<void> {
  return Effect.gen(function* () {
    const recorder = yield* activeTimings;
    if (recorder === undefined) return;

    const end = yield* elapsed(recorder);
    const [, placed] = pipe(
      spans,
      Array.reverse,
      Array.mapAccum(end, (until, span): [number, ReportedSpan] => {
        const start = until - Math.max(0, span.duration);
        return [start, { ...span, start }];
      }),
    );
    yield* recordReportedSpans(Array.reverse(placed));
  });
}

/**
 * Writes work counts as a short detail.
 * @param workload - Bounded counts by kind.
 * @returns Text such as `412 files`, or undefined without counts.
 */
function workloadDetail(workload: Readonly<Record<string, number>>): string | undefined {
  const parts = Array.map(Object.entries(workload), ([kind, count]) => `${count} ${kind}`);
  return Array.isReadonlyArrayEmpty(parts) ? undefined : parts.join(", ");
}
