/** Writes the RelKit block of a generated project's `AGENTS.md` and keeps any other text in the file. */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { GeneratorFileSystem } from "./generator-filesystem.js";
import type { CreateOptions } from "./options.js";
import { creationPackageManager, packageManagerCommands } from "./package-manager.js";

/** File that coding agents read for project instructions. */
export const AGENTS_FILE = "AGENTS.md";
/** First line of the block the creator owns in `AGENTS.md`. */
export const AGENTS_BLOCK_START = "<!-- relkit:start -->";
/** Last line of the block the creator owns in `AGENTS.md`. */
export const AGENTS_BLOCK_END = "<!-- relkit:end -->";

/**
 * Builds the marker-delimited block, at most ten lines. It names the docs directory, not files
 * in it, so renamed pages cannot make it stale.
 * @param check - Shell text that runs the project's `check` script.
 * @returns The block, without a trailing newline.
 */
export function agentsBlock(check: string): string {
  return [
    AGENTS_BLOCK_START,
    "## RelKit",
    "",
    "This project uses the installed version of RelKit. Its APIs may differ from what you remember.",
    "",
    "- Before you write RelKit code, read the docs for the installed version in `node_modules/relkit/docs`.",
    `- Run \`${check}\` after each change.`,
    "- RelKit errors carry a `RELKIT_*` code and a docs URL. Follow the URL for the fix.",
    AGENTS_BLOCK_END,
  ].join("\n");
}

/**
 * Puts the block into `AGENTS.md` text, replacing only an existing marked block.
 * @param existing - Current file text, or undefined when there is no file.
 * @param block - Block from {@link agentsBlock}.
 * @returns The new file text: other text is kept byte for byte, and a file without a complete
 * marked block gets the block appended after a blank line.
 */
export function mergeAgentsBlock(existing: string | undefined, block: string): string {
  if (existing === undefined || existing.trim() === "") return `${block}\n`;
  // Pairs the first end marker with the start marker nearest before it, so a stray start
  // marker earlier in the file is kept as text.
  const end = existing.indexOf(AGENTS_BLOCK_END);
  const start = end === -1 ? -1 : existing.lastIndexOf(AGENTS_BLOCK_START, end);
  if (start !== -1)
    return `${existing.slice(0, start)}${block}${existing.slice(end + AGENTS_BLOCK_END.length)}`;
  const separator = existing.endsWith("\n\n") ? "" : existing.endsWith("\n") ? "\n" : "\n\n";
  return `${existing}${separator}${block}\n`;
}

/**
 * Writes or updates `AGENTS.md` in the staged project unless `--no-agents` was passed.
 * @param root - Staged project root.
 * @param options - Creation options carrying `agents` and `packageManager`.
 * @returns Completion after `AGENTS.md` holds the block exactly once.
 */
export const writeAgentsFileEffect = Effect.fn("ProjectFiles.agents")(
  function* (root: string, options: CreateOptions) {
    if (options.agents === false) return;
    const fs = yield* GeneratorFileSystem;
    const path = join(root, AGENTS_FILE);
    const existing =
      (yield* fs.metadata(path)) === undefined ? undefined : yield* fs.readText(path);
    const check = packageManagerCommands(creationPackageManager(options.packageManager)).run(
      "check",
    );
    yield* fs.write(path, mergeAgentsBlock(existing, agentsBlock(check)), { mode: 0o644 });
    yield* fs.chmod(path, 0o644);
  },
  (effect) => observeExecution("generator", "generation.agents", effect),
);
