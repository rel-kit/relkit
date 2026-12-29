/**
 * The names and literals `auth.entities.ts` is built from: a model key or field name must be a
 * TypeScript identifier, and every string pasted into the generated source is escaped JSON.
 */
import { CodedError } from "relkit/diagnostics/failure";

/** A field type the mapping rules do not cover. */
export class AuthFieldUnsupportedError extends CodedError<"RELKIT_AUTH_FIELD_UNSUPPORTED"> {
  /**
   * @param message - The field and what no rule covers, in one sentence.
   * @param found - The value from the config.
   */
  constructor(message: string, found: string) {
    super({ code: "RELKIT_AUTH_FIELD_UNSUPPORTED", message, found });
    this.name = "AuthFieldUnsupportedError";
  }
}

/** A name the generated code uses as a property or binding. */
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/u;

/**
 * A string literal safe to paste into generated source: JSON, with the characters that could end a
 * comment, a script or a line escaped.
 * @param value - Any value.
 * @returns The literal.
 */
export function literal(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>/\u2028\u2029]/gu,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * Fails a model key or field name that is not a TypeScript identifier, before it reaches code.
 * @param where - The model or field, for the error.
 * @param value - The name.
 * @returns The name.
 * @throws AuthFieldUnsupportedError when it is not an identifier.
 */
export function identifier(where: string, value: string): string {
  if (IDENTIFIER.test(value)) return value;
  throw new AuthFieldUnsupportedError(
    `${where} has the name ${JSON.stringify(value)}, which is not a TypeScript identifier.`,
    value,
  );
}
