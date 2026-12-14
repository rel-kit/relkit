/**
 * Holds the editor's own TypeScript while the plugin runs. The plugin bundle shares the rename
 * planner and the check probes with the CLI, which import the CLI's private TypeScript; the bundle
 * (`scripts/package-editor.ts`) points that import here, so their parsing and node tests use the
 * instance tsserver loaded and the nodes of its program, never a second copy of another version.
 */
import type ts from "./typescript-parser.js";

let current: typeof ts | undefined;

/**
 * Records the editor's TypeScript; the plugin factory calls it before any hook runs.
 * @param typescript - The TypeScript tsserver passed to the plugin.
 */
export function useEditorTypeScript(typescript: typeof ts): void {
  current = typescript;
}

/**
 * The editor's TypeScript, once the plugin has started.
 * @returns The recorded instance, or undefined before the plugin factory ran.
 */
export const editorTypeScript = (): typeof ts | undefined => current;
