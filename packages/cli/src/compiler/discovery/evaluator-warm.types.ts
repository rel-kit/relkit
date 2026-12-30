/** IPC messages and the client contract of the warm development evaluator. */
import type { Effect } from "effect";
import type { EvaluatorOptions } from "./evaluator-request.types.js";
import type {
  EvaluatorModuleResult,
  EvaluatorRequest,
  EvaluatorResponse,
} from "./evaluator-protocol.types.js";

/** One evaluation request sent to the warm child. */
export interface WarmEvaluatorRequest {
  readonly id: number;
  readonly request: EvaluatorRequest;
  /** Project-relative files the caller knows changed, with their descriptor dependents. */
  readonly invalidate: readonly string[];
  /** Drops every cached snapshot first. */
  readonly full: boolean;
  /**
   * Snapshots a new child starts with, from a cached check: each stands for its module until
   * the module is invalidated, and none is imported (task 4.2 of `fast-start-and-build`).
   */
  readonly seed?: readonly EvaluatorModuleResult[];
}

/** The warm child's answer. */
export type WarmEvaluatorReply =
  | {
      readonly id: number;
      readonly response: EvaluatorResponse;
      /** Candidates imported again for this request, project-relative. */
      readonly reimported: readonly string[];
      /** Milliseconds the child spent on this request. */
      readonly durationMs?: number;
      /** Milliseconds from the child's start to its first request; on the first reply only. */
      readonly loadMs?: number;
    }
  | {
      readonly id: number;
      readonly error: string;
      /** Set when the child ended instead of answering. */
      readonly exitCode?: number;
    };

/** Successful warm evaluation with the candidates it imported again. */
export interface WarmEvaluation {
  readonly response: EvaluatorResponse;
  readonly reimported: readonly string[];
}

/** Session-owned warm evaluator. */
export interface WarmEvaluator {
  /**
   * Evaluates candidates, re-importing only changed modules and their dependents.
   * @param options - Ordinary evaluator options for this generation.
   * @param invalidate - Files known to have changed, with descriptor dependents.
   * @returns The response and the re-imported candidates; transport failures are defects.
   */
  readonly evaluate: (
    options: EvaluatorOptions,
    invalidate: readonly string[],
    seed?: readonly EvaluatorModuleResult[],
  ) => Effect.Effect<WarmEvaluation>;
  /** Stops the child; the next evaluation starts a new one. */
  readonly close: () => void;
}
