/** One checkbox line of a `tasks.md`. */
export interface ProgressTask {
  readonly id: string;
  readonly text: string;
  readonly done: boolean;
}

/** One numbered section of a `tasks.md` with its tasks. */
export interface ProgressPhase {
  readonly number: number;
  readonly title: string;
  readonly tasks: ProgressTask[];
}

/** What the progress file knows about one change. */
export interface ChangeProgress {
  readonly name: string;
  /** Path of the change's folder relative to `openspec/`, for links. */
  readonly path: string;
  /** First heading of the change's proposal. */
  readonly title: string;
  readonly phases: readonly ProgressPhase[];
  /** Titles under "Open questions" in the change's design. */
  readonly openQuestions: readonly string[];
  /** Date of the archive folder when the change has been archived. */
  readonly archivedOn?: string;
}

/** A 1.0 criterion and the phases, named by change and phase title, that close it. */
export interface Criterion {
  readonly name: string;
  readonly closedBy: readonly (readonly [change: string, phase: string])[];
}
