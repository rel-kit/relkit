/** Contract of the gate that holds `relkit dev`'s type-check while a save is reloaded. */

/** Holds and releases the running type-check. */
export interface TypecheckGate {
  /** Pauses the type-check, so the reload of a save has the CPU to itself. */
  readonly hold: () => void;
  /** Lets the type-check run again once the reload is served or has failed. */
  readonly release: () => void;
  /**
   * Connects the running checker; a checker started while the gate is held is paused at once.
   * @param pause - Pauses (`true`) or resumes (`false`) the checker.
   * @returns Disconnects this checker; it does nothing once another checker is connected.
   */
  readonly attach: (pause: (paused: boolean) => void) => () => void;
}

/** Options of `relkit dev`'s type-check watch. */
export interface TypecheckWatchOptions {
  /** Holds the checker while a save is reloaded; without one it always runs. */
  readonly gate?: TypecheckGate;
  /** Called once, when the first pass ended or when no checker can run. */
  readonly onFirstPass?: () => void;
}
