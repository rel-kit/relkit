/** Parsed shapes of type-checker watch output. */

/** One type error or warning with its source location. */
export interface TypecheckDiagnostic {
  readonly severity: "error" | "warning";
  /** Project-relative file; absent, with the position, for an error of the whole project. */
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
  /** Compiler code such as `TS2322`. */
  readonly code: string;
  readonly message: string;
}

/** Classification of one output line. */
export type TypecheckLine =
  | { readonly kind: "diagnostic"; readonly diagnostic: TypecheckDiagnostic }
  | { readonly kind: "started" }
  | { readonly kind: "finished"; readonly errors: number }
  | { readonly kind: "other" };
