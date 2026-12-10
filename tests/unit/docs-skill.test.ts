/** Keeps the `relkit-docs` skill and the `docs-writer` agent loadable and their paths current. */
import { expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");
const skill = join(root, ".agents/skills/relkit-docs");
const agent = join(root, ".claude/agents/docs-writer.md");
const files = [
  join(skill, "SKILL.md"),
  ...readdirSync(join(skill, "references")).map((name) => join(skill, "references", name)),
  agent,
];
const REPO_PATH =
  /^(?:(?:\.agents|\.claude|apps|docs|examples|integrations|packages|scripts|templates|tests)\/[^\s*<>]+|[A-Z_]+\.md|[a-z-]+\.json)$/u;

function frontmatter(path: string): string {
  return /^---\n([\s\S]*?)\n---\n/u.exec(readFileSync(path, "utf8"))?.[1] ?? "";
}

test("the skill's frontmatter names it and its description fits the limit", () => {
  const head = frontmatter(join(skill, "SKILL.md"));
  expect(head).toMatch(/^name: relkit-docs$/mu);
  const description = /^description: (.+)$/mu.exec(head)?.[1] ?? "";
  expect(description.length).toBeGreaterThan(0);
  expect(description.length).toBeLessThan(1024);
});

test("SKILL.md stays under 500 lines and its references sit one level deep", () => {
  expect(readFileSync(join(skill, "SKILL.md"), "utf8").split("\n").length).toBeLessThan(500);
  for (const name of readdirSync(join(skill, "references"), { withFileTypes: true }))
    expect(name.isFile()).toBe(true);
});

test("the docs-writer agent preloads the skill", () => {
  const head = frontmatter(agent);
  expect(head).toMatch(/^name: docs-writer$/mu);
  expect(head).toMatch(/^description: .+$/mu);
  expect(head).toMatch(/^skills:\n {2}- relkit-docs$/mu);
});

test("Claude Code finds the skill through .claude/skills", () => {
  expect(existsSync(join(root, ".claude/skills/relkit-docs/SKILL.md"))).toBe(true);
});

test("every relative link resolves", () => {
  const missing: string[] = [];
  for (const file of files)
    for (const [, target] of readFileSync(file, "utf8").matchAll(/\]\(([^)\s]+)\)/gu)) {
      if (/^[a-z]+:/u.test(target!) || target!.startsWith("#")) continue;
      const path = target!.split("#")[0]!;
      if (!existsSync(resolve(dirname(file), path))) missing.push(`${file}: ${target}`);
    }
  expect(missing).toEqual([]);
});

test("every repository path the skill and agent name exists", () => {
  const missing: string[] = [];
  let named = 0;
  for (const file of files)
    for (const [, span] of readFileSync(file, "utf8").matchAll(/`([^`\n]+)`/gu)) {
      const path = span!.replace(/\/$/u, "");
      if (!REPO_PATH.test(path) || path.includes("node_modules")) continue;
      named += 1;
      if (!existsSync(join(root, path))) missing.push(`${file}: ${path}`);
    }
  expect(named).toBeGreaterThan(20);
  expect(missing).toEqual([]);
});

function scriptsOf(path: string): Set<string> {
  const { scripts = {} } = JSON.parse(readFileSync(path, "utf8")) as {
    scripts?: Record<string, string>;
  };
  return new Set(Object.keys(scripts));
}

test("every bun script and script path the skill and agent name exists", () => {
  const rootScripts = scriptsOf(join(root, "package.json"));
  const docsScripts = scriptsOf(join(root, "apps/docs/package.json"));
  const spans = files.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/`([^`\n]+)`/gu)].map((match) => match[1]!),
  );
  const missing: string[] = [];
  let named = 0;
  for (const span of spans) {
    const run = /^bun (?:--cwd=(\S+) )?run ([\w:.-]+)(?: .*)?$/u.exec(span);
    if (run !== null && !run[2]!.includes("/") && !run[2]!.endsWith(".ts")) {
      named += 1;
      const [, cwd, name] = run;
      const found =
        cwd === undefined
          ? rootScripts.has(name!) || docsScripts.has(name!)
          : scriptsOf(join(root, cwd, "package.json")).has(name!);
      if (!found) missing.push(`bun run ${name}`);
    }
    if (/^(?:check|generate|docs|build):[a-z-]+$/u.test(span)) {
      named += 1;
      if (!rootScripts.has(span) && !docsScripts.has(span)) missing.push(span);
    }
    for (const token of span.startsWith("bun ") ? span.split(/\s+/u).slice(1) : []) {
      if (!/^(?:\.\/)?(?:scripts|apps|tests)\/[^\s*<>]+\.(?:ts|json)$/u.test(token)) continue;
      named += 1;
      if (!existsSync(join(root, token)) && !existsSync(join(root, "apps/docs", token)))
        missing.push(token);
    }
  }
  expect(named).toBeGreaterThan(10);
  expect([...new Set(missing)]).toEqual([]);
});
