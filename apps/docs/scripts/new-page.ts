/** `bun run docs:new <type> <path>`: scaffolds a docs page and regenerates the navigation. */
import { resolve } from "node:path";
import { scaffoldPage } from "../lib/new-page.js";

const app = resolve(import.meta.dir, "..");
const [type, path] = process.argv.slice(2);
if (type === undefined || path === undefined) {
  console.error(
    "Usage: bun run docs:new <type> <path>\nExample: bun run docs:new how-to docs/build/cache/purge-a-key",
  );
  process.exit(1);
}
try {
  const { changed, todo } = await scaffoldPage(app, type, path);
  const generate = Bun.spawnSync(["bun", "run", "generate"], {
    cwd: app,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (generate.exitCode !== 0) process.exit(generate.exitCode);
  console.log(`Wrote:\n${changed.map((file) => `  ${file}`).join("\n")}`);
  console.log(`\nTODO: ${todo}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
