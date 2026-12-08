import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { componentFindings, componentRuleLevels } from "../lib/component-rules.js";
import { candidateCounts, candidates, componentsUsed } from "../lib/component-usage.js";
import { componentProblems } from "../scripts/check-components.js";

const fence = "```";

test("components are read outside code, and a directive counts as a Callout", () => {
  const page = `<Steps>\n<Step>\n\nText\n\n</Step>\n</Steps>\n\n${fence}mdx\n<Tabs></Tabs>\n${fence}\n\n:::note\nBody\n:::\n\nUse \`<Card>\`.\n`;
  expect(componentsUsed(page)).toEqual(["Callout", "Step", "Steps"]);
  expect(componentsUsed("Plain prose.\n")).toEqual([]);
});

test("an option table with type and default columns is a type-table candidate", () => {
  const options = "| Option | Type | Default |\n| --- | --- | --- |\n| `ttl` | `number` | `60` |\n";
  const comparison = "| Provider | Type |\n| --- | --- |\n| Redis | Cache |\n";
  expect(candidates(options)).toEqual(["type-table"]);
  expect(candidates(comparison)).toEqual([]);
});

test("adjacent blocks in one language family are a code-group candidate outside CodeGroup", () => {
  const pair = `${fence}ts title="a.ts"\nconst a = 1;\n${fence}\n\n${fence}tsx title="b.tsx"\nconst b = 2;\n${fence}\n`;
  expect(candidateCounts(pair)["code-group"]).toBe(1);
  expect(candidateCounts(`<CodeGroup>\n\n${pair}\n</CodeGroup>\n`)["code-group"]).toBe(0);
  const commandAndOutput = `${fence}sh\ncurl x\n${fence}\n\n${fence}json\n{}\n${fence}\n`;
  expect(candidateCounts(commandAndOutput)["code-group"]).toBe(0);
});

test("a drawn file layout and a list of file paths are tree candidates", () => {
  expect(candidates(`${fence}txt\nsrc\n├── routes\n└── services\n${fence}\n`)).toEqual(["tree"]);
  const list =
    "- `src/routes/hello/route.ts` defines the route.\n- `src/services/hello/service.ts` exposes it.\n- `relkit.config.ts` configures the app.\n";
  expect(candidates(list)).toEqual(["tree"]);
  expect(candidates(`<FileTree>\n\n${list}\n</FileTree>\n`)).toEqual([]);
});

test("before and after blocks, the same file twice and diff fences are diff candidates", () => {
  const labelled = `${fence}ts title="Before"\nold();\n${fence}\n\nText.\n\n${fence}ts title="After"\nnow();\n${fence}\n`;
  expect(candidateCounts(labelled).diff).toBe(1);
  const sameFile = `${fence}ts title="src/a.ts — 0.8"\nold();\n${fence}\n\n<include source="x/a.ts" lang="ts" meta='title="src/a.ts"'>/_snippets/source/x/a.ts</include>\n`;
  expect(candidateCounts(sameFile)).toMatchObject({ diff: 1, "code-group": 0 });
  expect(candidateCounts(`${fence}diff\n-a\n+b\n${fence}\n`).diff).toBe(1);
});

test("required content inside a collapsed component or a later tab is reported", () => {
  const rules = (page: string) =>
    componentFindings(page).map(({ rule, line }) => `${rule}:${line}`);
  const accordion = `<Accordion>\n<AccordionItem title="Setup">\n\n<Callout type="warning">Careful.</Callout>\n\n</AccordionItem>\n</Accordion>\n`;
  expect(rules(accordion)).toEqual(["hidden-required:1"]);
  const expandable = `<Expandable title="More">\n\n## 1. Install it\n\n</Expandable>\n`;
  expect(rules(expandable)).toEqual(["hidden-required:1"]);
  const tabs = (second: string) =>
    `<Tabs>\n<Tab title="Postgres">\n\n## 1. Install it\n\n</Tab>\n<Tab title="MySQL">\n\n${second}\n\n</Tab>\n</Tabs>\n`;
  expect(rules(tabs("Use `mysql()`."))).toEqual([]);
  expect(rules(tabs('<Callout title="Before you begin">Docker.</Callout>'))).toEqual([
    "hidden-required:7",
  ]);
  expect(
    rules(
      `<Accordion>\n<AccordionItem title="Links">\n\n[API](/docs/api)\n\n</AccordionItem>\n</Accordion>\n`,
    ),
  ).toEqual([]);
});

test("Tabs need two alternatives, and an option table is a warning", () => {
  const single = `<Tabs>\n<Tab title="Only">Text.</Tab>\n</Tabs>\n`;
  expect(componentFindings(single).map(({ rule }) => rule)).toEqual(["tabs-alternatives"]);
  const options = "| Option | Type | Default |\n| --- | --- | --- |\n| `ttl` | `number` | `60` |\n";
  expect(componentFindings(options).map(({ rule }) => rule)).toEqual(["option-table"]);
  expect(componentRuleLevels["option-table"]).toBe("warning");
});

test("the committed pages have no finding at error level", async () => {
  const problems = await componentProblems(resolve(import.meta.dir, ".."));
  for (const [rule, lines] of Object.entries(problems))
    if (componentRuleLevels[rule as keyof typeof componentRuleLevels] === "error")
      expect(lines).toEqual([]);
});
