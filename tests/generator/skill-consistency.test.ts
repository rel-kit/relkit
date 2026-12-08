/** Ensures every starter ships the same application guidance and resolvable references. */
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const templates = ["minimal", "api", "agent", "fullstack", "tasks"];
const root = resolve(import.meta.dir, "../../templates/default/v1");
const skillDirectory = ".agents/skills/relkit";

/** Lists every file under a skill directory, relative to it, in a stable order. */
function skillFiles(template: string): string[] {
  return readdirSync(resolve(root, template, skillDirectory), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      resolve(entry.parentPath, entry.name).slice(
        resolve(root, template, skillDirectory).length + 1,
      ),
    )
    .sort();
}

const files = skillFiles("minimal");

test("all starters ship consistent domain guidance with usable local references", () => {
  expect(files.length).toBeGreaterThan(0);
  for (const template of templates) {
    expect(skillFiles(template), `${template} skill files`).toEqual(files);
  }
  for (const file of files) {
    const canonical = readFileSync(resolve(root, "minimal", skillDirectory, file), "utf8");
    for (const template of templates) {
      const path = resolve(root, template, skillDirectory, file);
      const source = readFileSync(path, "utf8");
      expect(source, `${template}/${file}`).toBe(canonical);
      for (const [, target] of source.matchAll(/\]\(([^)]+\.md)(?:#[^)]*)?\)/g)) {
        if (!target || /^[a-z]+:/i.test(target)) continue;
        expect(existsSync(resolve(dirname(path), target)), `${path} -> ${target}`).toBe(true);
      }
    }
  }
});
