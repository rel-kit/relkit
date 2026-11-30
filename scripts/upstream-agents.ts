/**
 * Chooses and installs one upstream version set for the agent adapters' scheduled job
 * (`.github/workflows/upstream-agents.yml`), and writes the issue for a failed set.
 *
 *   bun scripts/upstream-agents.ts select --set newest   # writes test-results/upstream-agents/newest.json
 *   bun scripts/upstream-agents.ts apply --set newest    # pins that set in the root catalog
 *   bun scripts/upstream-agents.ts issue --set newest    # prints the issue title and body as JSON
 *
 * `lower` is the lower bound of each range, `newest` the newest stable release inside it, and
 * `outside` the first stable release at or above its upper bound (reported only).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

/** Upstream packages whose ranges live in `catalogs.peer` and whose pins live in the catalog. */
export const UPSTREAM_AGENT_PACKAGES = [
  "langchain",
  "@langchain/core",
  "@langchain/langgraph",
  "deepagents",
  "langsmith",
  "ai",
  "@langchain/langgraph-checkpoint-sqlite",
  "@langchain/langgraph-checkpoint-postgres",
  "@langchain/langgraph-checkpoint-mongodb",
  "@langchain/langgraph-checkpoint-redis",
] as const;

export const UPSTREAM_SETS = ["lower", "newest", "outside"] as const;
export type UpstreamSet = (typeof UPSTREAM_SETS)[number];

/** Root manifest fields this script reads and rewrites. */
export interface RootCatalogs {
  readonly catalog: Readonly<Record<string, string>>;
  readonly catalogs: { readonly peer: Readonly<Record<string, string>> };
}

/** One chosen set: the installed version of each package, or null when none qualifies. */
export interface UpstreamSelection {
  readonly set: UpstreamSet;
  readonly versions: Readonly<Record<string, string | null>>;
  readonly pins: Readonly<Record<string, string>>;
}

const stable = (version: string) => /^\d+\.\d+\.\d+$/.test(version);
const ascending = (left: string, right: string) => Bun.semver.order(left, right);

/**
 * Picks the version of one package for a set.
 * @param set - Which end of the range to test.
 * @param range - Supported range from `catalogs.peer`, such as `>=1.5.10 <2.0.0`.
 * @param published - Every version npm lists for the package.
 * @returns The chosen version, or null when no published version qualifies.
 */
export function chooseVersion(
  set: UpstreamSet,
  range: string,
  published: readonly string[],
): string | null {
  const lower = /^>=\s*(\d+\.\d+\.\d+)/.exec(range)?.[1];
  if (lower === undefined) throw new Error(`Range has no lower bound: ${range}`);
  if (set === "lower") return lower;
  const releases = published.filter(stable).sort(ascending);
  if (set === "newest")
    return releases.filter((version) => Bun.semver.satisfies(version, range)).at(-1) ?? null;
  return (
    releases.find(
      (version) => ascending(version, lower) > 0 && !Bun.semver.satisfies(version, range),
    ) ?? null
  );
}

/**
 * Chooses the whole set from the ranges and the versions npm lists.
 * @param set - Which end of the ranges to test.
 * @param root - Root manifest with the development pins and the ranges.
 * @param published - Versions npm lists, keyed by package.
 * @returns The chosen versions beside the development pins.
 */
export function selectUpstream(
  set: UpstreamSet,
  root: RootCatalogs,
  published: Readonly<Record<string, readonly string[]>>,
): UpstreamSelection {
  const versions: Record<string, string | null> = {};
  const pins: Record<string, string> = {};
  for (const name of UPSTREAM_AGENT_PACKAGES) {
    const range = root.catalogs.peer[name];
    const pin = root.catalog[name];
    if (range === undefined || pin === undefined)
      throw new Error(`${name} needs a range in catalogs.peer and a pin in the catalog.`);
    versions[name] = chooseVersion(set, range, published[name] ?? []);
    pins[name] = pin;
  }
  return { set, versions, pins };
}

/**
 * Pins a chosen set in the root catalog; packages without a chosen version keep their pin.
 * @param root - Root manifest to rewrite.
 * @param selection - The chosen set.
 * @returns The rewritten manifest.
 */
export function applyUpstream<Root extends RootCatalogs>(root: Root, selection: UpstreamSelection) {
  const catalog = { ...root.catalog };
  for (const [name, version] of Object.entries(selection.versions))
    if (version !== null) catalog[name] = version;
  return { ...root, catalog };
}

/**
 * Writes the issue for a failed set; its title stays the same so one issue collects every run.
 * @param selection - The set that failed.
 * @param runUrl - Link to the failed run.
 * @returns Issue title and Markdown body naming each package and version that was installed.
 */
export function upstreamIssue(selection: UpstreamSelection, runUrl: string) {
  const label =
    selection.set === "lower"
      ? "the lower bound of each upstream range"
      : "the newest version in each upstream range";
  const rows = Object.entries(selection.versions).flatMap(([name, version]) =>
    version === null
      ? []
      : [
          `| \`${name}\` | \`${version}\` | ${version === selection.pins[name] ? "same as the pin" : `pin \`${selection.pins[name]}\``} |`,
        ],
  );
  return {
    title: `Upstream agent suites fail with ${label}`,
    body: [
      `The agent adapter suites failed with ${label} they support.`,
      "",
      "| Package | Installed version | Development pin |",
      "| --- | --- | --- |",
      ...rows,
      "",
      `Run: ${runUrl}`,
      "",
      "Fix the adapter, or end the range before the failing version (see `docs/dependencies.md`).",
    ].join("\n"),
  };
}

/** Reads every version npm lists for one package from the public registry. */
async function publishedVersions(name: string): Promise<string[]> {
  const response = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2f")}`, {
    headers: { accept: "application/vnd.npm.install-v1+json" },
  });
  if (!response.ok) throw new Error(`npm registry answered ${response.status} for ${name}`);
  const document = (await response.json()) as { readonly versions: Record<string, unknown> };
  return Object.keys(document.versions);
}

async function main(): Promise<void> {
  const [command] = process.argv.slice(2);
  const set = UPSTREAM_SETS.find(
    (value) => value === process.argv[process.argv.indexOf("--set") + 1],
  );
  if (set === undefined) throw new Error(`--set must be one of: ${UPSTREAM_SETS.join("|")}`);
  const root = resolve(import.meta.dir, "..");
  const manifestPath = join(root, "package.json");
  const selectionPath = join(root, "test-results", "upstream-agents", `${set}.json`);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as RootCatalogs;
  if (command === "select") {
    const published = Object.fromEntries(
      await Promise.all(
        UPSTREAM_AGENT_PACKAGES.map(async (name) => [name, await publishedVersions(name)] as const),
      ),
    );
    const selection = selectUpstream(set, manifest, published);
    await mkdir(dirname(selectionPath), { recursive: true });
    await writeFile(selectionPath, `${JSON.stringify(selection, null, 2)}\n`);
    console.log(JSON.stringify(selection.versions, null, 2));
    return;
  }
  const selection = JSON.parse(await readFile(selectionPath, "utf8")) as UpstreamSelection;
  if (command === "apply")
    await writeFile(
      manifestPath,
      `${JSON.stringify(applyUpstream(manifest, selection), null, 2)}\n`,
    );
  else if (command === "issue")
    console.log(JSON.stringify(upstreamIssue(selection, process.env.RUN_URL ?? "(local run)")));
  else throw new Error("Command must be select, apply or issue.");
}

if (import.meta.main) await main();
