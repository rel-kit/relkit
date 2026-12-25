/** Shapes of a descriptor rename (design D15), shared by `relkit rename` and the editor plugin. */
import type { TextEdit } from "../migration/code-edits.js";

/** The kinds `relkit rename` renames; a task and a job may share a name, so the kind is named. */
export type RenameKind =
  | "function"
  | "event-function"
  | "event"
  | "task"
  | "job"
  | "cache"
  | "bucket"
  | "channel"
  | "error"
  | "constants"
  | "prompt"
  | "tool"
  | "transform"
  | "agent"
  | "email"
  | "pdf"
  | "notification";

/** One rename: `relkit rename <kind> <from> <to>`. */
export interface RenameRequest {
  readonly kind: RenameKind;
  /** The current name, `<service>.<word>`. */
  readonly from: string;
  /** The new name, in the same service. */
  readonly to: string;
}

/** The descriptor a rename changes. */
export interface RenameTarget {
  /** Project-relative path of its file. */
  readonly path: string;
  /** The service's name, its folder in camelCase. */
  readonly service: string;
  /** The service's folder, ending with `/`. */
  readonly folder: string;
  readonly word: string;
  /** Whether the service is in the name form, so a one-word `id` takes the service from it. */
  readonly nameForm: boolean;
}

/** One line of the preview. */
export interface RenameLine {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

/** Every edit of a rename, computed from the sources alone. */
export interface RenamePlan {
  readonly target: RenameTarget;
  /** The file's move, when the word comes from the file name. */
  readonly move?: { readonly from: string; readonly to: string };
  /** The new text of each changed file; `undefined` removes the file. */
  readonly files: ReadonlyMap<string, string | undefined>;
  /**
   * The edits behind `files`, by each file's current path and in its current text's offsets; the
   * editor plugin turns them into rename locations and file-rename edits.
   */
  readonly edits: ReadonlyMap<string, readonly TextEdit[]>;
  readonly lines: readonly RenameLine[];
  /** What is keyed by the stored ID, for a kind whose ID data or routing uses. */
  readonly keyedBy?: string;
}

/** A rename the sources refuse, with the code the command reports. */
export interface RenameRefusal {
  readonly code:
    | "RELKIT_RENAME_UNKNOWN"
    | "RELKIT_RENAME_INVALID"
    | "RELKIT_RENAME_MAP_SERVICE"
    | "RELKIT_RENAME_TAKEN"
    | "RELKIT_RENAME_SERVICE";
  readonly message: string;
}
