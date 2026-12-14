/** The shape of a deprecation warning's text, shared by `relkit check` and the editor plugin. */

/** What one deprecation warning says; the caller adds the location. */
export interface DeprecationText {
  /** The RelKit code, such as `RELKIT_EXPORT_DEFAULT`. */
  readonly code: string;
  /** What is deprecated here. */
  readonly message: string;
  /** What to write instead, and the command that writes it. */
  readonly suggestion: string;
}
