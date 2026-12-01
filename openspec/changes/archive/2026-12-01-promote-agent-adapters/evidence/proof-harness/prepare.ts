/** Pins one upstream set in a project copy and points every RelKit package at the packed tarballs. */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
// Run inside the project copy: bun prepare.ts <lower|newest>. sweep.sh copies the RelKit checkout's
// root package.json (relkit-package.json) and the sets written by `scripts/upstream-agents.ts select`
// (upstream-<set>.json) next to this script.
const sets = ["lower", "newest"];
const set = sets[sets.indexOf(process.argv[2] ?? "")];
if (set === undefined) throw new Error("Usage: bun prepare.ts <lower|newest>");
const project = process.cwd();
const P = import.meta.dir;
const versions = JSON.parse(await readFile(join(P, `upstream-${set}.json`), "utf8")).versions as Record<string, string>;
const tarballs: Record<string, string> = {};
for (const file of await readdir(join(P, "tarballs"))) {
  const name = file === "relkit-0.9.4.tgz" ? "relkit" : file === "create-relkit-0.9.4.tgz" ? "create-relkit" : `@relkit/${file.replace(/^relkit-/, "").replace(/-0\.9\.4\.tgz$/, "")}`;
  tarballs[name] = `file:${join(P, "tarballs", file)}`;
}
const manifest = JSON.parse(await readFile(join(project, "package.json"), "utf8"));
const root = JSON.parse(await readFile(join(P, "relkit-package.json"), "utf8"));
for (const section of ["dependencies", "devDependencies"])
  for (const [name, spec] of Object.entries(manifest[section] ?? {}) as [string, string][])
    if (spec.startsWith("catalog:")) {
      const cat = spec.slice(8);
      manifest[section][name] = cat === "" ? root.catalog[name] : root.catalogs[cat][name];
    }
delete manifest.pnpm;
const deps = (manifest.dependencies ??= {});
const pick = ["langchain", "@langchain/core", "@langchain/langgraph", "deepagents", "langsmith", "@langchain/langgraph-checkpoint-postgres"];
for (const name of pick) deps[name] = versions[name];
deps.pg = "8.23.0";
deps["@relkit/client"] = "0.9.4";
for (const section of ["dependencies", "devDependencies"])
  for (const name of Object.keys(manifest[section] ?? {}))
    if (tarballs[name]) manifest[section][name] = tarballs[name];
manifest.overrides = { ...(manifest.overrides ?? {}), ...tarballs };
for (const name of pick) manifest.overrides[name] = versions[name];
await writeFile(join(project, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(Object.fromEntries(pick.map((n) => [n, versions[n]]))));
