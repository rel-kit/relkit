/**
 * Masks a message taken from the application's configuration before it is shown: the message
 * usually names what is missing (an unset variable), but may hold a secret, such as credentials
 * inside URLs and `password=`-style pairs. Paths under the application root are shortened.
 */

/** Longest configuration message shown; the rest is cut. */
const MAXIMUM_MESSAGE_LENGTH = 300;

/**
 * Masks secrets and the application root in a message taken from user code.
 * @param message - Raw message.
 * @param root - Application root, replaced by `.`.
 * @returns The first line, at most {@link MAXIMUM_MESSAGE_LENGTH} characters, with URL user
 * information and secret-named values replaced by `***`.
 */
export function sanitizeConfigMessage(message: string, root: string): string {
  const firstLine = (message.split(/\r?\n/u)[0] ?? "").trim();
  const masked = firstLine
    .replaceAll(root, ".")
    // scheme://user:password@host → scheme://***@host
    // Greedy up to the last "@" before the host, so a password containing "@" is masked whole.
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/]+@/giu, "$1***@")
    // password=…, token: …, secret=… and similar pairs
    .replace(
      /\b([a-z0-9_-]*(?:password|passwd|pwd|secret|token|credential|api[_-]?key)[a-z0-9_-]*)(\s*[=:]\s*)[^\s,;)]+/giu,
      "$1$2***",
    );
  return masked.length > MAXIMUM_MESSAGE_LENGTH
    ? `${masked.slice(0, MAXIMUM_MESSAGE_LENGTH)}…`
    : masked;
}
