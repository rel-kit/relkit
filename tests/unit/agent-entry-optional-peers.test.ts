/**
 * Every agent loads `relkit/agents` and `relkit/agent-adapters` (an adapter's authoring entry calls
 * `defineAgentRuntime`), so neither may load an optional peer of `relkit` such as `@ag-ui/core`,
 * which only the AG-UI transport needs. The static value imports of both entries are followed
 * through `relkit`'s sources; type-only imports and dynamic imports are left out, as they load
 * nothing when the entry is evaluated.
 */
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const source = resolve(import.meta.dir, "../../packages/relkit/src");
const manifest = JSON.parse(readFileSync(resolve(source, "../package.json"), "utf8")) as {
  readonly peerDependenciesMeta: Record<string, { readonly optional?: boolean }>;
};
const optionalPeers = Object.entries(manifest.peerDependenciesMeta)
  .filter(([, meta]) => meta.optional === true)
  .map(([name]) => name);

/** Value imports and re-exports of one module: `import type` and `export type` are skipped. */
function valueSpecifiers(text: string): string[] {
  const statements = text.matchAll(
    /^\s*(import|export)\s+(?!type\b)(?:[^;]*?\sfrom\s+)?["']([^"']+)["']/gm,
  );
  return [...statements].map((match) => match[2]!);
}

/** Bare packages an entry loads when it is evaluated, with the module that imports each. */
function loadedPackages(entry: string): Map<string, string> {
  const packages = new Map<string, string>();
  const seen = new Set<string>();
  const pending = [entry];
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const specifier of valueSpecifiers(readFileSync(file, "utf8"))) {
      if (specifier.startsWith(".")) {
        const target = resolve(dirname(file), specifier).replace(/\.js$/, ".ts");
        if (existsSync(target)) pending.push(target);
      } else {
        const name = specifier.startsWith("@")
          ? specifier.split("/").slice(0, 2).join("/")
          : specifier.split("/")[0]!;
        if (!packages.has(name)) packages.set(name, file.slice(source.length + 1));
      }
    }
  }
  return packages;
}

test("the agent entries load no optional peer of relkit", () => {
  expect(optionalPeers).toContain("@ag-ui/core");
  for (const entry of ["agent-adapters/index.ts", "agents/index.ts"]) {
    const loaded = loadedPackages(resolve(source, entry));
    const optional = [...loaded].filter(([name]) => optionalPeers.includes(name));
    expect({ entry, optional }).toEqual({ entry, optional: [] });
  }
});
