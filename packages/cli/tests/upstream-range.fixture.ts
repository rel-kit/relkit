/**
 * Installs the published LangChain adapter metadata beside upstream packages at chosen versions.
 * The requirements come from the adapter's own manifest, so the tests follow its real ranges.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Layer } from "effect";
import { canonicalJson, type IntegrationDependencyRequirement } from "relkit/contracts";
import { SelectedDependenciesLive } from "relkit/provider/dependencies";
import { compilerLayer } from "../src/services/compiler.service.js";

const manifestPath = new URL(
  "../../../integrations/packages/langchain/package.json",
  import.meta.url,
);

/** The adapter manifest the release publishes, read as data and never evaluated. */
export const adapterManifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
  readonly name: string;
  readonly version: string;
  readonly relkit: {
    readonly integration: { readonly dependencies: readonly IntegrationDependencyRequirement[] };
  };
};

/** Requirements of the agent-execution capability, keyed by package. */
export const requirements = adapterManifest.relkit.integration.dependencies.filter((entry) =>
  entry.capabilities.includes("agent-execution"),
);

/** Capabilities shared by the check and build tests. */
export const capabilities = Layer.mergeAll(compilerLayer, SelectedDependenciesLive);

/**
 * Reads the lower bound of a `>=low <high` range.
 * @param requirement - One declared upstream requirement.
 * @returns The lowest version the range accepts.
 */
export function lowerBound(requirement: IntegrationDependencyRequirement): string {
  return (
    /^>=?\s*(\d+\.\d+\.\d+)/.exec(requirement.supportedRange)?.[1] ?? requirement.supportedRange
  );
}

/**
 * Reads the highest tested version, or the lower bound when the manifest records none.
 * @param requirement - One declared upstream requirement.
 * @returns The version a release has been tested with.
 */
export function testedThrough(requirement: IntegrationDependencyRequirement): string {
  const tested = (requirement as { readonly testedThrough?: string }).testedThrough;
  return tested ?? lowerBound(requirement);
}

/**
 * Returns a version with one part raised and the parts after it reset.
 * @param version - Exact `major.minor.patch` version.
 * @param part - The part to raise.
 * @returns The raised version.
 */
export function raise(version: string, part: "major" | "minor"): string {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return part === "major" ? `${major + 1}.0.0` : `${major}.${minor + 1}.0`;
}

/**
 * Writes a project whose adapter and upstream packages are installed at the given versions.
 * @param versions - Installed version of each upstream package.
 * @param extra - Further manifest fields per package, such as an upstream's own dependencies.
 * @returns The project root and the integration plan the compiler would emit for it.
 */
export function upstreamProject(
  versions: Readonly<Record<string, string>>,
  extra: Readonly<Record<string, object>> = {},
) {
  const root = mkdtempSync(join(tmpdir(), "relkit-upstream-range-"));
  writeFileSync(join(root, "package.json"), '{"name":"upstream-range","private":true}');
  writeFileSync(join(root, "bun.lock"), "");
  const install = (name: string, manifest: object) => {
    const directory = join(root, "node_modules", name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, "package.json"), JSON.stringify(manifest));
    writeFileSync(join(directory, "index.js"), 'throw new Error("must not evaluate");');
  };
  install(adapterManifest.name, {
    name: adapterManifest.name,
    version: adapterManifest.version,
    type: "module",
    exports: { ".": "./index.js" },
    relkit: adapterManifest.relkit,
  });
  for (const [name, version] of Object.entries(versions))
    install(name, {
      name,
      version,
      type: "module",
      exports: { ".": "./index.js" },
      ...extra[name],
    });
  const plan = {
    version: 1 as const,
    graphHash: "upstream-range",
    integrations: [
      {
        integrationId: "langchain",
        capability: "agent-execution",
        adapterId: "langchain",
        protocolVersion: 1,
        packageName: adapterManifest.name,
        packageVersion: adapterManifest.version,
        exportName: "./runtime",
        requirements,
      },
    ],
  };
  return { root, plan, encodedPlan: canonicalJson(plan) };
}

/**
 * Installs every agent-execution package at one chosen version.
 * @param choose - Picks the version of each requirement.
 * @returns Versions keyed by package.
 */
export function versionsBy(
  choose: (requirement: IntegrationDependencyRequirement) => string,
): Record<string, string> {
  return Object.fromEntries(requirements.map((entry) => [entry.package, choose(entry)]));
}
