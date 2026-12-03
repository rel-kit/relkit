/**
 * Runs actionlint and zizmor on the workflows with pinned releases, each checked against its SHA-256.
 * Both run offline. actionlint also runs shellcheck when the machine has it. zizmor fails from medium
 * severity and prints nothing lower. An accepted finding carries its reason beside the line in a
 * `zizmor: ignore[rule]` comment. A new version changes the version and the checksums here.
 *
 *   bun scripts/workflow-lint.ts
 */
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

/** One release archive. */
export interface Archive {
  readonly url: string;
  readonly sha256: string;
}
interface Tool {
  readonly name: string;
  readonly args: readonly string[];
  readonly archives: Readonly<Record<string, Archive>>;
}

const actionlint = (target: string, sha256: string): Archive => ({
  url: `https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_${target}.tar.gz`,
  sha256,
});
const zizmor = (target: string, sha256: string): Archive => ({
  url: `https://github.com/zizmorcore/zizmor/releases/download/v1.33.1/zizmor-${target}.tar.gz`,
  sha256,
});

/** The pinned tools, by `<platform>-<architecture>`. */
export const TOOLS: readonly Tool[] = [
  {
    name: "actionlint",
    args: [],
    archives: {
      "darwin-arm64": actionlint(
        "darwin_arm64",
        "aba9ced2dee8d27fecca3dc7feb1a7f9a52caefa1eb46f3271ea66b6e0e6953f",
      ),
      "linux-arm64": actionlint(
        "linux_arm64",
        "325e971b6ba9bfa504672e29be93c24981eeb1c07576d730e9f7c8805afff0c6",
      ),
      "linux-x64": actionlint(
        "linux_amd64",
        "8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8",
      ),
    },
  },
  {
    name: "zizmor",
    args: ["--offline", "--no-progress", "--min-severity=medium", ".github/workflows"],
    archives: {
      "darwin-arm64": zizmor(
        "aarch64-apple-darwin",
        "68516d45723aac36e9c87c47d56e8418009fcb919c6ceb44514d85b9d0c1c011",
      ),
      "linux-arm64": zizmor(
        "aarch64-unknown-linux-gnu",
        "aa487c792a7cbbe86e4f8dccd3b66de33b3b51813c090aaa0842d7ea08a3fc35",
      ),
      "linux-x64": zizmor(
        "x86_64-unknown-linux-gnu",
        "3e6a301c7a820a2501915f5a9de8c0486da82bdec7965f068477538a98743d43",
      ),
    },
  },
];

/**
 * Refuses an archive whose content is not the pinned one.
 * @param content - Downloaded bytes. @param archive - Pinned archive.
 */
export function verifyArchive(content: Uint8Array, archive: Archive): void {
  const actual = createHash("sha256").update(content).digest("hex");
  if (actual !== archive.sha256)
    throw new Error(`${archive.url} has SHA-256 ${actual}, not ${archive.sha256}`);
}

/** Downloads, verifies and unpacks one tool. @returns The path of its executable. */
async function install(tool: Tool, directory: string): Promise<string> {
  const platform = `${process.platform}-${process.arch}`;
  const archive = tool.archives[platform];
  if (archive === undefined) throw new Error(`No pinned ${tool.name} for ${platform}`);
  const response = await fetch(archive.url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${archive.url} answered ${response.status}`);
  const content = new Uint8Array(await response.arrayBuffer());
  verifyArchive(content, archive);
  const path = join(directory, `${tool.name}.tar.gz`);
  await writeFile(path, content);
  const unpacked = Bun.spawnSync(["tar", "-xzf", path, "-C", directory, tool.name]);
  if (unpacked.exitCode !== 0) throw new Error(unpacked.stderr.toString());
  return join(directory, tool.name);
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const directory = await mkdtemp(join(tmpdir(), "relkit-workflow-lint-"));
  const failed: string[] = [];
  try {
    for (const tool of TOOLS) {
      const command = [await install(tool, directory), ...tool.args];
      const run = Bun.spawn(command, { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
      if ((await run.exited) !== 0) failed.push(tool.name);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  if (failed.length > 0) {
    console.error(`Workflow checks failed: ${failed.join(", ")}`);
    process.exit(1);
  }
  console.log("Workflow checks passed.");
}
