/**
 * Finds failures and warnings that go around the one printer: advice typed by hand, a code at the
 * start of a message, a direct write to the terminal, a log without a code, and a `catch` that
 * drops what it caught. Accepted sites are in `error-presentation-allowed.ts`, whose counts may
 * only shrink.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { presentationSites } from "./error-presentation-rules.js";
import type {
  AllowedSites,
  PresentationDrift,
  PresentationSite,
} from "./error-presentation.types.js";

const SOURCES = [
  "packages/{cli,create-relkit,relkit,better-auth,inspector,testing}/src/**/*.ts",
  "integrations/packages/*/src/**/*.ts",
];

/**
 * Reads every covered source file.
 * @param root - The repository root.
 * @returns The sites, by file.
 */
export function scanPresentation(root: string): readonly PresentationSite[] {
  return SOURCES.flatMap((pattern) => [...new Bun.Glob(pattern).scanSync({ cwd: root })])
    .map((file) => file.replaceAll("\\", "/"))
    .sort()
    .flatMap((file) => presentationSites(file, readFileSync(resolve(root, file), "utf8")));
}

/**
 * Compares the sites with the allow-list. Fewer sites than allowed is a drift too: the list shrinks
 * with the code.
 * @param sites - What the source holds.
 * @param allowed - The accepted sites.
 * @returns One entry per file and rule whose count differs.
 */
export function presentationDrift(
  sites: readonly PresentationSite[],
  allowed: readonly AllowedSites[],
): readonly PresentationDrift[] {
  const found = Map.groupBy(sites, ({ file, rule }) => `${file} ${rule}`);
  const accepted = Map.groupBy(allowed, ({ file, rule }) => `${file} ${rule}`);
  const keys = [...new Set([...found.keys(), ...accepted.keys()])].sort();

  return keys
    .map((key) => driftOf(found.get(key) ?? [], accepted.get(key) ?? []))
    .filter((drift) => drift !== undefined)
    .filter((drift) => drift.found !== drift.allowed);
}

function driftOf(
  here: readonly PresentationSite[],
  listed: readonly AllowedSites[],
): PresentationDrift | undefined {
  const [first] = [...here, ...listed];

  return first === undefined
    ? undefined
    : {
        file: first.file,
        rule: first.rule,
        allowed: listed.reduce((total, { count }) => total + count, 0),
        found: here.length,
        lines: here.map(({ line }) => line),
      };
}

async function main(): Promise<void> {
  const root = resolve(import.meta.dir, "..");
  const sites = scanPresentation(root);
  const { ALLOWED_SITES } = await import("./error-presentation-allowed.js");
  const drift = presentationDrift(sites, ALLOWED_SITES);

  if (process.argv.includes("--list")) {
    for (const { file, line, rule } of sites) {
      console.log(`${file}:${line} ${rule}`);
    }
  }

  for (const { file, rule, allowed, found, lines } of drift) {
    console.log(`${file} ${rule}: ${found} found, ${allowed} allowed (lines ${lines.join(", ")})`);
  }
  console.log(
    `Error presentation: ${sites.length} accepted sites, ${drift.length} differences from the allow-list.`,
  );
  if (drift.length > 0) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  await main();
}
