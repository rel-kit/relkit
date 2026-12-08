/** Keeps vocabulary violations counted per term and out of the failing findings. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { checkUserText, checkVocabulary, markdownProse } from "../../scripts/user-text.ts";
import {
  formatVocabulary,
  loadVocabulary,
  vocabularyApplies,
  vocabularyCounts,
  vocabularyFindings,
  type VocabularyTerm,
} from "../../scripts/user-text-vocabulary.ts";

const root = resolve(import.meta.dir, "../..");
const terms: VocabularyTerm[] = [
  { term: "template", definition: "", evidence: "", disallowed: ["starter"], exceptions: [] },
  {
    term: "Inspector",
    definition: "",
    evidence: "",
    disallowed: ["inspector"],
    caseSensitive: true,
    exceptions: ["@relkit/inspector"],
  },
  { term: "route", definition: "", evidence: "", disallowed: [], exceptions: [] },
];
const page = (source: string) => [{ path: "page.mdx", source, regions: markdownProse(source) }];

test("a disallowed word in prose is found with its location, not in code", () => {
  const findings = vocabularyFindings(
    terms,
    page("Pick a template.\n\nThe Starter and two starters use `starter` code.\n"),
  );
  expect(findings.map(({ line, column, term, text }) => [line, column, term, text])).toEqual([
    [3, 5, "template", "Starter"],
    [3, 21, "template", "starters"],
  ]);
});

test("case-sensitive words and exception phrases are respected", () => {
  const source = "Open the Inspector. The inspector shows traces. Install @relkit/inspector.\n";
  const findings = vocabularyFindings(terms, page(source));
  expect(findings.map(({ column, text }) => [column, text])).toEqual([[25, "inspector"]]);
});

test("counts cover every term with a disallowed word, zero included", () => {
  const findings = vocabularyFindings(terms, page("A starter.\n"));
  expect(vocabularyCounts(terms, findings)).toEqual({ template: 1, Inspector: 0 });
  expect(formatVocabulary(terms, findings, false)).toEqual([
    "Vocabulary warnings: 1 (template 1, Inspector 0). Pass --vocabulary to list them.",
  ]);
  expect(formatVocabulary(terms, findings, true)[0]).toBe(
    'page.mdx:1:3 [vocabulary] "starter": write "template"',
  );
  expect(formatVocabulary([], [], false)).toEqual([]);
});

test("the vocabulary applies to authored pages and READMEs only", () => {
  expect(vocabularyApplies("apps/docs/content/docs/index.mdx")).toBe(true);
  expect(vocabularyApplies("apps/docs/content/blog/post.mdx")).toBe(false);
  expect(vocabularyApplies("packages/cli/README.md")).toBe(true);
  expect(vocabularyApplies("apps/docs/CONTRIBUTING.md")).toBe(false);
});

test("the repository vocabulary defines each term once, and violations do not fail the check", () => {
  const vocabulary = loadVocabulary(root);
  expect(vocabulary.length).toBeGreaterThanOrEqual(23);
  expect(new Set(vocabulary.map(({ term }) => term)).size).toBe(vocabulary.length);
  for (const { definition, evidence } of vocabulary) {
    expect(definition).toMatch(/^[A-Z][^\n]+\.$/u);
    expect(evidence.length).toBeGreaterThan(0);
  }
  expect(Array.isArray(checkVocabulary(root))).toBe(true);
  expect(checkUserText(root)).toEqual([]);
});
