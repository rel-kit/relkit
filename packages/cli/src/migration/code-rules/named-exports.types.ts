/** Types of rule `named-exports` (design D2). */
import type { CodeFinding } from "../code-migration.types.js";
import type { CodeSource } from "../code-parser.js";
import type { ExportChange } from "./named-exports-plan.js";

/** What the rule needs to export one descriptor file under its word. */
export interface OwnEditsOptions {
  /** The parsed descriptor file. */
  readonly source: CodeSource;
  /** Its planned change: the word, the old export and any `id` to write. */
  readonly change: ExportChange;
  /** Findings collected for the file, extended in place. */
  readonly findings: CodeFinding[];
  /** Project-relative path of the file. */
  readonly path: string;
}
