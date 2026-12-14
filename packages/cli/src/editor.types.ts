/**
 * Shapes the editor plugin's hooks share: the injected TypeScript, what a name resolves to, the
 * hook context, a rename's starting point and a deprecated form.
 */
import type ts from "./typescript-parser.js";
import type { DeprecationText } from "./compiler/deprecation-texts.types.js";
import type { RenameKind } from "./rename/rename.types.js";

/** TypeScript implementation injected by the editor; never import a second runtime copy. */
export interface EditorModules {
  readonly typescript: typeof ts;
}

/** A `Relkit.Names` entry that a string spells, and the descriptor the registry points it at. */
export interface NamedDescriptor {
  /** The name, `<service>.<word>`. */
  readonly name: string;
  /** The `Relkit.Names` interface that holds it, such as `Functions`. */
  readonly registry: string;
  /** The descriptor's declaration: its exported variable or `export default`. */
  readonly declaration: ts.Declaration;
}

/** What the plugin reads about the project besides the program. */
export interface EditorProject {
  /** Absolute project root with forward slashes. */
  readonly root: string;
  /** A file's modification time, when the host can tell. */
  readonly modifiedTime: (path: string) => Date | undefined;
}

/** Writes one line to the editor's log; a no-op where the host has no logger. */
export type EditorLog = (message: string) => void;

/** What every hook installer reads: the host, the proxy it fills, and the project. */
export interface EditorHookContext {
  /** The editor's TypeScript. */
  readonly typescript: typeof ts;
  /** The host's language service. */
  readonly service: ts.LanguageService;
  /** The plugin's proxy, whose methods forward to the host until a hook replaces them. */
  readonly proxy: ts.LanguageService;
  /** The project root and file times. */
  readonly project: EditorProject;
  /** Where a hook that throws writes why. */
  readonly log: EditorLog;
}

/** A rename's starting point: the descriptor it renames and the text the editor replaces. */
export interface RenameSite {
  readonly kind: RenameKind;
  /** The name, `<service>.<word>`. */
  readonly name: string;
  readonly service: string;
  readonly word: string;
  /** The word as written at the caret. */
  readonly triggerSpan: ts.TextSpan;
}

/** One deprecated form and the node it is shown at. */
export interface DeprecatedForm {
  readonly node: ts.Node;
  readonly text: DeprecationText;
}
