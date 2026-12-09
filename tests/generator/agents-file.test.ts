/** Proves every template gets the RelKit block in `AGENTS.md` once, that `--no-agents` leaves it out, and that an existing `AGENTS.md` keeps its other text. */
import { afterAll, expect, test } from "bun:test";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  AGENTS_BLOCK_END,
  AGENTS_BLOCK_START,
  agentsBlock,
  mergeAgentsBlock,
} from "../../packages/create-relkit/src/agents-file.js";
import {
  CREATE_TEMPLATES,
  formatCreateHelp,
  generateProject,
  normalizeCreateOptions,
  planCreate,
} from "../../packages/create-relkit/src/index.js";

const templates = resolve(import.meta.dir, "../../templates/default/v1");
const parent = await mkdtemp(join(tmpdir(), "relkit-agents-file-"));
afterAll(() => rm(parent, { recursive: true, force: true }));

const occurrences = (text: string, part: string) => text.split(part).length - 1;

async function create(name: string, flags: readonly string[], templateRoot = templates) {
  const options = normalizeCreateOptions([name, ...flags, "--no-install", "--no-git"]);
  const result = await generateProject(options, { cwd: parent, templateRoot });
  return { result, read: () => readFile(join(result.destination, "AGENTS.md"), "utf8") };
}

test("the block stays within ten lines and names the docs directory", () => {
  const block = agentsBlock("bun run check");
  expect(block.split("\n").length).toBeLessThanOrEqual(10);
  expect(block.startsWith(AGENTS_BLOCK_START)).toBe(true);
  expect(block.endsWith(AGENTS_BLOCK_END)).toBe(true);
  expect(block).toContain("`node_modules/relkit/docs`");
  expect(block).toContain("`bun run check`");
  expect(block).toContain("`RELKIT_*`");
});

test.each([...CREATE_TEMPLATES])(
  "the %s template writes AGENTS.md with the block once",
  async (template) => {
    const { result, read } = await create(`agents-${template}`, ["--template", template]);
    const text = await read();
    expect(result.files).toContain("AGENTS.md");
    expect(text).toBe(`${agentsBlock("bun run check")}\n`);
    expect(occurrences(text, AGENTS_BLOCK_START)).toBe(1);
    expect(occurrences(text, AGENTS_BLOCK_END)).toBe(1);
  },
);

test("--no-agents writes no AGENTS.md and leaves it out of the preview", async () => {
  const flags = ["--template", "api", "--no-agents"];
  expect(normalizeCreateOptions(["agents-off", ...flags]).agents).toBe(false);
  const plan = await planCreate(normalizeCreateOptions(["agents-off-plan", ...flags]), {
    cwd: parent,
    templateRoot: templates,
  });
  expect(plan.files).not.toContain("AGENTS.md");
  const { result } = await create("agents-off", flags);
  expect(result.files).not.toContain("AGENTS.md");
  expect(await Bun.file(join(result.destination, "AGENTS.md")).exists()).toBe(false);
});

test("the preview lists AGENTS.md and the block names the selected package manager", async () => {
  const plan = await planCreate(normalizeCreateOptions(["agents-plan"]), {
    cwd: parent,
    templateRoot: templates,
  });
  expect(plan.files).toContain("AGENTS.md");
  const { read } = await create("agents-npm", ["--package-manager", "npm"]);
  expect(await read()).toContain("`npm run check`");
});

test("help documents --no-agents", () => {
  expect(formatCreateHelp()).toContain("--no-agents");
});

test("an existing AGENTS.md keeps its text and gets only the marked block", async () => {
  const root = join(parent, "templates-with-agents");
  await cp(join(templates, "minimal"), join(root, "minimal"), { recursive: true });
  const before = "# Team rules\n\nUse tabs.\n";
  const after = "\n## Deploy\n\nAsk first.\n";
  const stale = `${AGENTS_BLOCK_START}\nOld RelKit text.\n${AGENTS_BLOCK_END}`;
  await writeFile(join(root, "minimal", "AGENTS.md"), `${before}${stale}${after}`);
  const replaced = await (await create("agents-replace", [], root)).read();
  expect(replaced).toBe(`${before}${agentsBlock("bun run check")}${after}`);

  await writeFile(join(root, "minimal", "AGENTS.md"), before);
  const appended = await (await create("agents-append", [], root)).read();
  expect(appended).toBe(`${before}\n${agentsBlock("bun run check")}\n`);
  expect(occurrences(appended, AGENTS_BLOCK_START)).toBe(1);
});

test("merging is idempotent and never duplicates the block", () => {
  const block = agentsBlock("pnpm run check");
  const once = mergeAgentsBlock("Notes", block);
  expect(once).toBe(`Notes\n\n${block}\n`);
  expect(mergeAgentsBlock(once, block)).toBe(once);
  expect(mergeAgentsBlock(undefined, block)).toBe(`${block}\n`);
  const unterminated = `${AGENTS_BLOCK_START}\nkept\n`;
  const withStray = mergeAgentsBlock(unterminated, block);
  expect(withStray).toBe(`${unterminated}\n${block}\n`);
  expect(mergeAgentsBlock(withStray, block)).toBe(withStray);
});
