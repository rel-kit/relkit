/**
 * Types of the merge step of rule `agents-adapter-import` (`agents-adapter-merge.ts`): the import
 * declarations it may merge, narrowed so the merge reads their braces without assertions.
 */
import type ts from "../../typescript-parser.js";

/** An `import { … } from "relkit/agents/adapter"` declaration, value or type-only. */
export type NamedAdapterImport = ts.ImportDeclaration & {
  readonly importClause: ts.ImportClause & { readonly namedBindings: ts.NamedImports };
};
