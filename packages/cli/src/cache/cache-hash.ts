/** SHA-256 in hexadecimal: the one hash the cache names payloads and digests inputs with. */
import { createHash } from "node:crypto";

/**
 * Hashes bytes or text.
 * @param content - Bytes, or text hashed as UTF-8.
 * @returns Lower-case hexadecimal SHA-256.
 */
export function sha256(content: Uint8Array | string): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * Hashes an ordered list of parts, each one ended by a line feed, so `["a", "bc"]` and
 * `["ab", "c"]` differ.
 * @param parts - Parts in a fixed order; none may contain a line feed.
 * @returns Lower-case hexadecimal SHA-256.
 */
export function sha256Lines(parts: readonly string[]): string {
  const hash = createHash("sha256");
  for (const part of parts) hash.update(`${part}\n`);
  return hash.digest("hex");
}
