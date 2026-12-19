/**
 * Shared setup of the library build tests: a copy of a fixture with a package manifest and a
 * `tsconfig.json`, and `relkit build` run in process.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../packages/cli/src/main.ts";
import { copyProject } from "../fixtures/cli/commands-core-fixture.ts";

/** The `tsconfig.json` each copy gets, as a package author would write it. */
export const TSCONFIG = {
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    verbatimModuleSyntax: true,
  },
  include: ["src/**/*.ts", "relkit.config.ts"],
};

/** Copies a fixture with a package manifest and a `tsconfig.json`. */
export async function project(fixture: string, peer = true) {
  const root = await copyProject(`tests/compiler/fixtures/${fixture}`);
  const manifest = {
    name: "@acme/moyasar",
    version: "1.2.0",
    type: "module",
    ...(peer ? { peerDependencies: { relkit: "^1.0.0" } } : {}),
    devDependencies: { relkit: "workspace:*" },
  };
  await writeFile(join(root, "package.json"), JSON.stringify(manifest, null, 2));
  await writeFile(join(root, "tsconfig.json"), JSON.stringify(TSCONFIG));
  return root;
}

/** Runs `relkit build` and returns its exit status and output. */
export async function build(root: string) {
  const output: string[] = [];
  const code = await runCli(["build", "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
  });
  return { code, output: output.join("\n") };
}
