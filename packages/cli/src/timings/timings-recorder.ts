/**
 * The in-memory span store behind `--timings`. One recorder belongs to one process and one
 * invocation; observed operations open and close spans in it, replies from the check worker and
 * the evaluator add finished spans, and the reporter reads a copy once at readiness or exit.
 * After that it records nothing. It holds labels and durations only, never paths or values.
 */
import { Array, Order } from "effect";
import type {
  ReportedSpan,
  SpanOpening,
  SpanPlacement,
  TimingSpan,
  TimingsRecorder,
  TimingsRecorderOptions,
} from "./timings.types.js";

/** A span that has started and not finished. */
type OpenSpan = Omit<TimingSpan, "duration">;

/**
 * Creates an empty recorder.
 * @param options - Selected format and the origin spans are measured from.
 * @returns A recorder whose spans are ordered by start.
 */
export function makeTimingsRecorder(options: TimingsRecorderOptions): TimingsRecorder {
  const opened = new Map<number, OpenSpan>();
  const finished = new Map<number, TimingSpan>();
  let next = 0;
  let reported = false;
  const open = ({ name, parent, detail, at }: SpanOpening) => {
    next += 1;
    if (!reported) opened.set(next, { id: next, name, start: at, ...optional(parent, detail) });
    return next;
  };
  const close = (id: number, at: number) => {
    const span = opened.get(id);
    if (span === undefined) return;
    opened.delete(id);
    finished.set(id, { ...span, duration: Math.max(0, at - span.start) });
  };
  const add = (spans: readonly ReportedSpan[], { parent, at }: SpanPlacement) => {
    if (reported) return;
    // Reported spans keep their own nesting: their ids are renumbered, their parents follow.
    const renumbered = new Map<number, number>();
    for (const span of spans) {
      next += 1;
      if (span.id !== undefined) renumbered.set(span.id, next);
      const owner = span.parent === undefined ? parent : (renumbered.get(span.parent) ?? parent);
      const duration = Math.max(0, span.duration);
      finished.set(next, {
        id: next,
        name: span.name,
        start: span.start ?? Math.max(0, at - duration),
        duration,
        ...optional(owner, span.detail),
      });
    }
  };
  return {
    format: options.format,
    origin: options.origin,
    now: () => Date.now() - options.origin,
    open,
    close,
    add,
    spans: () => Array.sort([...finished.values()], byStart),
    claimReport: () => {
      if (reported) return false;
      reported = true;
      opened.clear();
      return true;
    },
    reported: () => reported,
  };
}

/** Orders spans by start, then by the order they were opened. */
const byStart = Order.combine(
  Order.mapInput(Order.Number, (span: TimingSpan) => span.start),
  Order.mapInput(Order.Number, (span: TimingSpan) => span.id),
);

/**
 * Omits an absent parent or detail instead of storing `undefined`.
 * @param parent - Optional enclosing span.
 * @param detail - Optional detail.
 * @returns An object to spread into a span.
 */
function optional(
  parent: number | undefined,
  detail: string | undefined,
): { readonly parent?: number; readonly detail?: string } {
  return {
    ...(parent === undefined ? {} : { parent }),
    ...(detail === undefined ? {} : { detail }),
  };
}
