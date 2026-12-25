/** Regenerates the committed graph of `examples/commerce`, which names the RelKit version of each service it imports from a package. Versioning runs it, and it refreshes an already versioned candidate. */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

function run(args: readonly string[]): void {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`bun ${args.join(" ")} failed (${result.status})`);
}

// The check loads the example's configuration, so the packages it imports have to be built.
const dependencies = "--filter=@relkit/example-commerce^...";
run(["x", "turbo", "run", "build", dependencies, "--output-logs=errors-only"]);
run(["packages/cli/dist/bin.js", "check", "--project-root", "examples/commerce"]);
