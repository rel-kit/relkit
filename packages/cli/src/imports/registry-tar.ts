/**
 * Reads one file from a package tarball in memory (design D28 and D29, Labs): a minimal reader of
 * the gzipped ustar archives npm publishes, with GNU long names. It writes nothing and runs no code
 * of the package.
 */
import { gunzipSync } from "node:zlib";
import { Option } from "effect";

/** The most bytes a tarball may unpack to. */
const MAX_UNPACKED_BYTES = 256 * 1024 * 1024;

const BLOCK = 512;

/**
 * Finds a file in a gzipped tarball by its path below the archive's top folder.
 * @param gzipped - The `.tgz` bytes.
 * @param path - The path below the top folder, such as `dist/contract.json`; npm's top folder is
 *   `package/`, and any other is accepted too.
 * @returns The file's UTF-8 text, or none when the archive has no such file.
 * @throws Error when the bytes are not gzip or unpack past the limit.
 * @experimental
 */
export function tarballFileText(gzipped: Uint8Array, path: string): Option.Option<string> {
  const tar = gunzipSync(gzipped, { maxOutputLength: MAX_UNPACKED_BYTES });
  let longName: string | undefined;
  for (let offset = 0; offset + BLOCK <= tar.length;) {
    const header = tar.subarray(offset, offset + BLOCK);
    if (header.every((byte) => byte === 0)) return Option.none();
    const size = Number.parseInt(text(header, 124, 12).trim() || "0", 8);
    const type = String.fromCharCode(header[156] ?? 0);
    const body = tar.subarray(offset + BLOCK, offset + BLOCK + size);
    const name = longName ?? fullName(header);
    longName = undefined;
    if (type === "L") longName = text(body, 0, size);
    else if ((type === "0" || type === "\0") && belowTop(name) === path)
      return Option.some(new TextDecoder().decode(body));
    offset += BLOCK + Math.ceil(size / BLOCK) * BLOCK;
  }
  return Option.none();
}

/** A header's name, joined to its ustar prefix. */
function fullName(header: Uint8Array): string {
  const name = text(header, 0, 100);
  const ustar = text(header, 257, 6).startsWith("ustar");
  const prefix = ustar ? text(header, 345, 155) : "";
  return prefix === "" ? name : `${prefix}/${name}`;
}

/** The path without the archive's top folder. */
function belowTop(name: string): string {
  const clean = name.replace(/^\.\//u, "");
  return clean.slice(clean.indexOf("/") + 1);
}

/** A NUL-terminated field. */
function text(bytes: Uint8Array, start: number, length: number): string {
  const field = bytes.subarray(start, start + length);
  const end = field.indexOf(0);
  return new TextDecoder().decode(end === -1 ? field : field.subarray(0, end));
}
