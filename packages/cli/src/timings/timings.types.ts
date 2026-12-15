/**
 * Shapes of the stage timings `--timings` collects: one span per observed CLI operation, the
 * recorder that owns them for one process, and the report printed after readiness or exit.
 * Times are milliseconds since the invocation's origin, so spans from other processes line up.
 */
import type { TIMING_STAGES } from "./timings-stages.js";

/** Presentation `--timings` selects: a human table or one JSON document. */
export type TimingsFormat = "table" | "json";

/** Operation label of a printed stage. */
export type TimingStageName = keyof typeof TIMING_STAGES;

/** A stage's name, duration and detail: what another process reports about work it did. */
export interface StageDuration {
  /** Bounded operation label, such as `project.evaluate`; never a path or an input value. */
  readonly name: string;
  /** Milliseconds the work took. */
  readonly duration: number;
  /** Short safe detail printed beside the stage, such as `412 files` or a provider entry. */
  readonly detail?: string;
}

/** A finished span another process or a reply reported, before it receives an identity here. */
export interface ReportedSpan extends StageDuration {
  /** Milliseconds from the invocation's origin; omitted to mean "ended when it was added". */
  readonly start?: number;
  /** Identity in the sender's recorder; children refer to it. */
  readonly id?: number;
  /** Sender's identity of the enclosing span. */
  readonly parent?: number;
}

/** One finished span of this recorder. */
export interface TimingSpan extends StageDuration {
  /** Process-local identity; parents refer to it. */
  readonly id: number;
  /** Milliseconds from the invocation's origin to the span's start. */
  readonly start: number;
  /** Identity of the enclosing span, absent for a span that no recorded span contains. */
  readonly parent?: number;
}

/** A span to open: its operation, enclosing span, detail and start. */
export interface SpanOpening {
  readonly name: string;
  readonly parent: number | undefined;
  readonly detail?: string | undefined;
  /** Milliseconds since the origin. */
  readonly at: number;
}

/** Where reported spans go: the enclosing span, and the time they are added at. */
export interface SpanPlacement {
  readonly parent: number | undefined;
  /** Milliseconds since the origin; a span without a start ends here. */
  readonly at: number;
}

/**
 * Mutable, process-owned span store; one per invocation that asked for timings. Open spans are
 * kept apart and never handed out, so every span it returns is finished.
 */
export interface TimingsRecorder {
  /** Format the invocation asked for. */
  readonly format: TimingsFormat;
  /** The origin, in milliseconds since the epoch. */
  readonly origin: number;
  /** Milliseconds since the origin from the process clock, for code that runs outside an Effect. */
  readonly now: () => number;
  /** Opens a span and returns its identity. */
  readonly open: (opening: SpanOpening) => number;
  /** Finishes an open span; finishing twice keeps the first duration. */
  readonly close: (id: number, at: number) => void;
  /** Adds finished spans, keeping the nesting the reporter sent. */
  readonly add: (spans: readonly ReportedSpan[], placement: SpanPlacement) => void;
  /** Copy of every finished span in start order. */
  readonly spans: () => readonly TimingSpan[];
  /** Marks the report printed; returns false when it already was. */
  readonly claimReport: () => boolean;
  /** Whether the report was printed; nothing is recorded after that. */
  readonly reported: () => boolean;
}

/** Inputs of a recorder. */
export interface TimingsRecorderOptions {
  readonly format: TimingsFormat;
  /** The origin, in milliseconds since the epoch. */
  readonly origin: number;
}

/** A printed stage and its depth in the report's tree. */
export interface PlacedStage {
  readonly span: TimingSpan & { readonly name: TimingStageName };
  readonly depth: number;
}

/** One printed stage line. */
export interface TimingStageLine {
  /** Operation label of the span. */
  readonly name: TimingStageName;
  /** Human label printed in the table. */
  readonly label: string;
  readonly start: number;
  readonly duration: number;
  /** Nesting under other printed stages; depth zero lines sum with "outside stages" to the total. */
  readonly depth: number;
  readonly detail?: string;
}

/** The report `--timings` prints. */
export interface TimingsReport {
  /** Milliseconds from the origin to readiness or exit. */
  readonly total: number;
  /** Total minus the depth-zero stages. */
  readonly outside: number;
  readonly stages: readonly TimingStageLine[];
}
