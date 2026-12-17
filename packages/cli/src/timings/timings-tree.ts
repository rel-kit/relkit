/**
 * Places printed stages in a tree for the `--timings` report. A stage's parent is its nearest
 * printed ancestor; a stage whose ancestors were recorded in another fiber or callback, where the
 * current span was not passed on, falls back to the smallest printed stage whose interval
 * contains it. A stage nested directly in a stage of the same name is folded into it.
 */
import { Array, pipe, Result } from "effect";
import { isTimingStage } from "./timings-stages.js";
import type { PlacedStage, TimingSpan } from "./timings.types.js";

/** A recorded span whose operation is a printed stage. */
type StageSpan = PlacedStage["span"];

/**
 * Selects the printed stages and computes their depth.
 * @param spans - Every recorded span, in start order.
 * @returns Finished stage spans in start order with their depth.
 */
export function placeStages(spans: readonly TimingSpan[]): readonly PlacedStage[] {
  const byId = new Map(Array.map(spans, (span) => [span.id, span] as const));
  const printed = Array.filter(spans, (span): span is StageSpan => isTimingStage(span.name));
  const ids = new Set(Array.map(printed, (span) => span.id));
  const parents = new Map(
    Array.map(printed, (span) => [
      span.id,
      chainParent(span, byId, ids) ?? container(span, printed),
    ]),
  );
  const folded = new Set(
    Array.filterMap(printed, (span) => {
      const parent = parents.get(span.id);
      return parent !== undefined && byId.get(parent)?.name === span.name
        ? Result.succeed(span.id)
        : Result.failVoid;
    }),
  );
  return pipe(
    printed,
    Array.filter((span) => !folded.has(span.id)),
    Array.map((span) => ({
      span,
      depth: depthOf(span.id, { parents, folded, limit: printed.length }),
    })),
  );
}

/**
 * Finds the nearest printed ancestor through recorded parents.
 * @param span - Printed span.
 * @param byId - Every recorded span by identity.
 * @param printed - Identities of printed spans.
 * @returns The ancestor's identity, or undefined when the chain has none.
 */
function chainParent(
  span: TimingSpan,
  byId: ReadonlyMap<number, TimingSpan>,
  printed: ReadonlySet<number>,
): number | undefined {
  let parent = span.parent;
  while (parent !== undefined && !printed.has(parent)) parent = byId.get(parent)?.parent;
  return parent;
}

/**
 * Finds the smallest printed stage whose interval contains a span with no printed ancestor.
 * @param span - Printed span without a printed ancestor.
 * @param printed - Printed spans.
 * @returns The container's identity, or undefined for a top-level stage.
 */
function container(span: TimingSpan, printed: readonly TimingSpan[]): number | undefined {
  const end = span.start + span.duration;
  // A container starts first, or starts together and was recorded first; equal spans never
  // contain each other both ways, which keeps the tree free of cycles.
  const containers = Array.filter(
    printed,
    (candidate) =>
      candidate.id !== span.id &&
      (candidate.start < span.start ||
        (candidate.start === span.start && candidate.id < span.id)) &&
      candidate.start + candidate.duration >= end,
  );
  return Array.reduce(containers, undefined as TimingSpan | undefined, (best, candidate) =>
    best === undefined || candidate.duration < best.duration ? candidate : best,
  )?.id;
}

/**
 * Counts the printed, unfolded ancestors of a stage.
 * @param id - Stage identity.
 * @param tree - Printed parent of each printed stage, the stages folded into a parent of the
 *   same name, and the number of printed stages, which bounds the walk.
 * @returns Depth in the printed tree.
 */
function depthOf(
  id: number,
  {
    parents,
    folded,
    limit,
  }: {
    readonly parents: ReadonlyMap<number, number | undefined>;
    readonly folded: ReadonlySet<number>;
    readonly limit: number;
  },
): number {
  let depth = 0;
  let parent = parents.get(id);
  for (let step = 0; parent !== undefined && step < limit; step += 1) {
    if (!folded.has(parent)) depth += 1;
    parent = parents.get(parent);
  }
  return depth;
}
