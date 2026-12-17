/**
 * The gate between `relkit dev`'s reloads and its parallel type-check (task 5.6). The watch
 * worker holds it when a save is admitted and releases it when that save's reload has been
 * served or has failed; meanwhile the checker is paused, so a pass that the save started, or one
 * still running from an earlier save, waits instead of competing with the reload for the CPU.
 * The checker's own file watching still sees the save and checks it once released. The gate
 * outlives any one checker process: a checker started again while it is held starts paused.
 */
import type { TypecheckGate } from "./typecheck-gate.types.js";
export type { TypecheckGate } from "./typecheck-gate.types.js";

/**
 * Creates an open gate with no checker attached.
 * @returns The gate; holding and releasing before a checker is attached only records the state.
 */
export function typecheckGate(): TypecheckGate {
  let held = false;
  let pause: ((paused: boolean) => void) | undefined;
  return {
    hold: () => {
      held = true;
      pause?.(true);
    },
    release: () => {
      held = false;
      pause?.(false);
    },
    attach: (next) => {
      pause = next;
      if (held) next(true);
      return () => {
        if (pause === next) pause = undefined;
      };
    },
  };
}
