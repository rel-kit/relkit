/** Prepares real SQLite/auth through candidate-only metadata and runtime installs. */
import { strict as assert } from "node:assert";
import { cp, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Schema } from "effect";
import { readManifests, readPackedManifest } from "../../pack-and-smoke-create-relkit-pack.js";
import { buildAndInstall, install } from "./production-packed-project.js";
import { prepareAuthJobs } from "./production-auth-jobs.js";

const Catalog = Schema.Struct({
  relkit: Schema.Struct({
    buildCatalog: Schema.Struct({
      dependencies: Schema.Record(Schema.String, Schema.String),
    }),
  }),
});

const TypeScriptConfig = Schema.Struct({
  compilerOptions: Schema.Record(Schema.String, Schema.Json),
  files: Schema.Array(Schema.String),
  include: Schema.Array(Schema.String),
  exclude: Schema.optionalKey(Schema.Array(Schema.String)),
});

/**
 * Preserves the sample's effective options and aliases without its workspace-only extends.
 * @param root - Owned external auth developer fixture, before its first build.
 * @param example - Maintained auth sample inheriting the adjacent commerce configuration.
 * @returns After publishing the same effective settings in a self-contained configuration.
 */
export async function writeAuthTypeScriptConfig(root: string, example: string): Promise<void> {
  const decode = Schema.decodeUnknownSync(Schema.fromJsonString(TypeScriptConfig));
  const inherited = decode(await readFile(resolve(example, "../commerce/tsconfig.json"), "utf8"));
  const own = decode(await readFile(join(example, "tsconfig.json"), "utf8"));
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify(
      {
        ...inherited,
        ...own,
        compilerOptions: { ...inherited.compilerOptions, ...own.compilerOptions },
      },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
}

/**
 * Reads the dependency pins of the actual packed generator rather than source bytes.
 * @param tarballs - Candidate archive paths indexed by their first-party package name.
 * @returns Verified generator catalog metadata.
 */
async function packedCatalog(tarballs: ReadonlyMap<string, string>) {
  const path = tarballs.get("create-relkit");
  assert.ok(path, "Candidate generator tarball is absent");
  return Schema.decodeUnknownSync(Catalog)(await readPackedManifest(path)).relkit.buildCatalog;
}

/**
 * Builds and reinstalls the maintained sample with its real native requirements.
 * @param root - Owned acceptance fixture or relocated application root.
 * @param registry - Candidate registry origin serving only verified first-party tarballs.
 * @param manifests - Current workspace release package identities and source locations.
 * @param tarballs - Candidate archive paths indexed by their first-party package name.
 * @returns The relocated production SQLite/auth installation, and its developer source moved aside.
 */
export async function preparePackedAuth(
  root: string,
  registry: string,
  manifests: Awaited<ReturnType<typeof readManifests>>,
  tarballs: ReadonlyMap<string, string>,
) {
  const developer = join(root, "auth-developer");
  const example = resolve(import.meta.dirname, "../../../examples/auth");
  await cp(join(example, "src"), join(developer, "src"), { recursive: true });
  await cp(join(example, "relkit.config.ts"), join(developer, "relkit.config.ts"));
  await writeAuthTypeScriptConfig(developer, example);
  await prepareAuthJobs(developer);
  const catalog = await packedCatalog(tarballs);
  const dependencies = Object.fromEntries(
    ["relkit", "@relkit/better-auth", "@relkit/client", "@relkit/postgres"].map((name) => [
      name,
      manifests.get(name)!.manifest.version,
    ]),
  );
  // The sample's functions import zod directly, so it is installed at the sample's version.
  const sample = JSON.parse(await readFile(join(example, "package.json"), "utf8")) as {
    dependencies: Record<string, string>;
  };
  Object.assign(dependencies, {
    zod: sample.dependencies.zod,
    "better-auth": catalog.dependencies["better-auth"],
  });
  await writeFile(
    join(developer, "package.json"),
    JSON.stringify({
      name: "production-auth-proof",
      private: true,
      type: "module",
      dependencies,
      devDependencies: {
        "@relkit/cli": manifests.get("@relkit/cli")!.manifest.version,
        typescript: catalog.dependencies.typescript,
        "@types/bun": catalog.dependencies["@types/bun"],
        "@cloudflare/workers-types": catalog.dependencies["@cloudflare/workers-types"],
      },
      overrides: { "@better-fetch/fetch": catalog.dependencies["@better-fetch/fetch"] },
    }),
  );
  await install(developer, registry, join(root, "auth-developer-cache"), false);
  const production = await buildAndInstall(root, developer, registry, "auth");
  // The image is built from this source with the `relkit docker` files; moving it keeps the
  // relocated installation from resolving anything through the developer's path.
  const source = join(root, "auth-source");
  await rename(developer, source);
  return { ...production, source };
}
