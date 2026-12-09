/** Keeps the app skill's template copies equal to its one source, and the source within its rules. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  APP_SKILL_SOURCE,
  checkCopies,
  checkSource,
  syncCopies,
  templateSkillPath,
} from "../../scripts/sync-app-skill.ts";

const root = resolve(import.meta.dir, "../..");
const fixture = await mkdtemp(join(tmpdir(), "relkit-app-skill-"));
const templates = ["minimal", "api"];

afterAll(() => rm(fixture, { recursive: true, force: true }));

/** Writes one file under the fixture root. */
async function write(path: string, text: string): Promise<void> {
  await mkdir(join(fixture, path, ".."), { recursive: true });
  await writeFile(join(fixture, path), text);
}

const skill = (description: string, body = "Body.\n"): string =>
  `---\nname: relkit\ndescription: ${description}\n---\n\n${body}`;

test("the repository source follows its rules and every template copy equals it", () => {
  expect(checkSource(root)).toEqual([]);
  expect(checkCopies(root)).toEqual([]);
});

test("a copy that differs, lacks a file or holds an extra file fails; sync repairs it", async () => {
  await write(`${APP_SKILL_SOURCE}/SKILL.md`, skill("Does work.", "[cli](references/cli.md)\n"));
  await write(`${APP_SKILL_SOURCE}/references/cli.md`, "CLI\n");
  syncCopies(fixture, templates);
  expect(checkCopies(fixture, templates)).toEqual([]);

  await write(`${templateSkillPath("api")}/references/cli.md`, "Edited in one template\n");
  await write(`${templateSkillPath("minimal")}/references/extra.md`, "Not in the source\n");
  await rm(join(fixture, templateSkillPath("minimal"), "SKILL.md"));
  expect(checkCopies(fixture, templates)).toEqual([
    expect.stringContaining("minimal/.agents/skills/relkit/SKILL.md: missing"),
    expect.stringContaining("minimal/.agents/skills/relkit/references/extra.md: not in"),
    expect.stringContaining("api/.agents/skills/relkit/references/cli.md: differs"),
  ]);

  syncCopies(fixture, templates);
  expect(checkCopies(fixture, templates)).toEqual([]);
});

test("a source with a long description, a long body or a broken link fails", async () => {
  await write(
    `${APP_SKILL_SOURCE}/SKILL.md`,
    skill("x".repeat(1024), `${"line\n".repeat(500)}[gone](references/gone.md)\n`),
  );
  expect(checkSource(fixture)).toEqual([
    expect.stringContaining("description has 1024 characters"),
    expect.stringContaining("keep it under 500"),
    expect.stringContaining("link to references/gone.md does not resolve"),
  ]);
});
