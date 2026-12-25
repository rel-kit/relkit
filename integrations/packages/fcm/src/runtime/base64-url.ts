/**
 * Encodes bytes as URL-safe Base64 without padding.
 * @param bytes - The bytes. @returns The text.
 */
export function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
