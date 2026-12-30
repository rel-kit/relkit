/**
 * Masks secrets in text RelKit did not write: a driver's error, a registry's reply, a child's
 * output. It keeps every line and never shortens; the printer does that.
 */

const MASK = "***";

/**
 * The end of a secret's name. What stands before it stays in the text without being matched, and
 * the length is bounded: a long line without a secret must not take quadratic time.
 */
const SECRET_NAME =
  "(?:password|passwd|passphrase|pwd|secret|token|credential|api[_-]?key|access[_-]?key|account[_-]?key|private[_-]?key)[a-z0-9_-]{0,64}";

const HEADER_NAME = "(?:authorization|cookie)";

/** Each pattern keeps its groups and masks the rest. The order matters: whole headers come first. */
const RULES: readonly (readonly [pattern: RegExp, replacement: string])[] = [
  [/-----BEGIN ([A-Z ]*PRIVATE KEY)-----[\s\S]*?(?:-----END \1-----|$)/gu, `$1 ${MASK}`],
  // Greedy up to the last "@" before the host, so a password that contains "@" is masked whole.
  [/\b([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s/"'`]{1,512}@/giu, `$1${MASK}@`],
  // A password that contains "/". A port is not one: `http://localhost:4873/@acme/shop`.
  [
    /\b([a-z][a-z0-9+.-]{0,30}:\/\/)[^\s/"'`:@]{0,512}:(?!\d{1,5}(?:[/?#]|$))[^\s"'`]{0,512}@/giu,
    `$1${MASK}@`,
  ],
  // JSON inside a string: \"password\":\"hunter2\".
  [
    new RegExp(
      `((?:${SECRET_NAME}|${HEADER_NAME})\\\\+["']\\s*:\\s*\\\\+["'])[^\\r\\n]*?(?=\\\\+["']|[\\r\\n]|$)`,
      "giu",
    ),
    `$1${MASK}`,
  ],
  // A whole header inside quotes ends at the closing one; any other ends with its line.
  [
    new RegExp(
      `(["'\`])((?:proxy-|set-)?${HEADER_NAME}\\s*[:=]\\s*)(?:\\\\.|(?!\\1)[^\\\\\\r\\n])*\\1`,
      "giu",
    ),
    `$1$2${MASK}$1`,
  ],
  [
    new RegExp(
      `(${HEADER_NAME}["']?\\s*[:=]\\s*)(?:(["'])(?:\\\\.|(?!\\2)[^\\\\\\r\\n])*\\2|(?!\\s*\\*{3})[^\\r\\n]+)`,
      "giu",
    ),
    `$1$2${MASK}$2`,
  ],
  [/\b(Bearer)\s+(?!authenticat|authoriz)[A-Za-z0-9._~+/=-]{8,}/giu, `$1 ${MASK}`],
  // Base64 has an upper-case letter, a digit or padding; "Basic validation" has none.
  [/\b(Basic)\s+(?=[A-Za-z0-9+/]*[A-Z0-9=])[A-Za-z0-9+/]{4,}={0,2}/gu, `$1 ${MASK}`],
  // A quoted value without its closing quote, as in output cut short, ends with its line.
  [
    new RegExp(`(${SECRET_NAME}["']?\\s*[=:]\\s*)(["'])(?:\\\\.|(?!\\2)[^\\\\\\r\\n])*\\2?`, "giu"),
    `$1$2${MASK}$2`,
  ],
  [new RegExp(`(${SECRET_NAME}\\s*[=:]\\s*)(?:[^\\s,;)&"'}]|,(?=[^\\s,]))+`, "giu"), `$1${MASK}`],
  // The login of a registry in an `.npmrc`, which is base64.
  [/\b(_auth\s*=\s*)[^\s"']+/gu, `$1${MASK}`],
  [/([?&](?:key|sig|auth|code|sslpassword|[a-z0-9_-]{0,64}signature)=)[^\s&#"'`]+/giu, `$1${MASK}`],
  [/(?<![\w-])eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/gu, MASK],
  [
    /\b(?:sk-[A-Za-z0-9_-]{16,}|(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9+/=]{8,}|re_[A-Za-z0-9_]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|glpat-[A-Za-z0-9_-]{16,}|npm_[A-Za-z0-9]{16,}|xox[abeoprs]-[A-Za-z0-9-]{8,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{20,})/gu,
    MASK,
  ],
];

/** A shorter value, such as `1` or `dev`, would mask ordinary words. */
const SHORTEST_SECRET = 4;

/**
 * Masks the secrets in a text.
 * @param text - Text that may hold credentials.
 * @param secrets - Exact values to mask, such as those of environment variables declared secret.
 * @returns The text with every line kept and each secret replaced by `***`.
 * @example redactText("connect postgres://app:hunter2@db/app"); // "connect postgres://***@db/app"
 */
export function redactText(text: string, secrets: readonly string[] = []): string {
  const known = secrets
    .filter((secret) => secret.length >= SHORTEST_SECRET)
    // The longest first, so a secret that contains another one is masked whole.
    .sort((left, right) => right.length - left.length)
    .reduce((masked, secret) => masked.replaceAll(secret, MASK), text);

  return RULES.reduce(
    (masked, [pattern, replacement]) => masked.replace(pattern, replacement),
    known,
  );
}
