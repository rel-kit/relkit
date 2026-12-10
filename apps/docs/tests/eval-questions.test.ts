/** Checks that the fixed question set names real pages and that each page still states the required facts. */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const content = resolve(root, "content");

interface Question {
  readonly id: string;
  readonly question: string;
  readonly routes: string | readonly string[];
  readonly expected: readonly string[];
  readonly severity?: string;
  readonly skip?: boolean;
}

const load = async (): Promise<readonly Question[]> => {
  const parsed = Bun.YAML.parse(await readFile(resolve(root, "evals/questions.yaml"), "utf8")) as {
    questions: Question[];
  };
  return parsed.questions;
};

const routesOf = (question: Question): readonly string[] =>
  typeof question.routes === "string" ? [question.routes] : question.routes;

const sourceOf = (route: string): string | undefined => {
  const path = route.replace(/^\//u, "");
  return [`${path}.mdx`, `${path}/index.mdx`]
    .map((file) => resolve(content, file))
    .find(existsSync);
};

/** Reduces MDX to comparable prose: links become their text, and code marks, emphasis and table pipes go. */
const normalize = (text: string): string =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/^\|?[\s:|-]+\|?$/gmu, " ")
    .replace(/[`*]/gu, "")
    .replace(/\|/gu, " ")
    .replace(/\s+/gu, " ")
    .toLowerCase()
    .trim();

test("the question set has 25 questions that cover the required areas", async () => {
  const questions = await load();
  expect(questions).toHaveLength(25);
  expect(new Set(questions.map(({ id }) => id)).size).toBe(25);
  const area = (prefix: string) => questions.filter(({ id }) => id.startsWith(`${prefix}-`)).length;
  expect(area("cap")).toBe(17);
  expect(area("config")).toBe(2);
  expect(area("cli")).toBe(1);
  expect(area("error")).toBe(3);
  expect(area("upgrade")).toBe(2);
  for (const question of questions) {
    expect(question.id).toMatch(/^[a-z0-9][a-z0-9-]*$/u);
    expect(question.question.length).toBeGreaterThan(10);
    expect(question.expected.length).toBeGreaterThanOrEqual(2);
    expect(
      Object.keys(question).filter(
        (key) => !["id", "question", "routes", "expected"].includes(key),
      ),
    ).toEqual([]);
  }
});

test("the question set covers every capability in the feature catalog", async () => {
  const { features } = await import("../scripts/feature-catalog.js");
  const questions = await load();
  const routes = new Set(questions.flatMap(routesOf));
  // The catalog lists some capabilities under the page of their neighbour; each guide must be a route or share its directory.
  for (const feature of features) {
    const guide = `/${feature.guide.replace(/\/index$/u, "")}`;
    const directory = guide.split("/").slice(0, 4).join("/");
    const covered = [...routes].some(
      (route) => route === guide || route.startsWith(`${directory}`),
    );
    expect(covered, `${feature.id} (${guide})`).toBe(true);
  }
});

test("every route in the question set is a page and states each required fact", async () => {
  for (const question of await load()) {
    const pages: string[] = [];
    for (const route of routesOf(question)) {
      const file = sourceOf(route);
      expect(file, `${question.id}: no page for ${route}`).toBeDefined();
      pages.push(normalize(await readFile(file as string, "utf8")));
    }
    for (const fact of question.expected) {
      const needle = normalize(fact);
      expect(
        pages.some((page) => page.includes(needle)),
        `${question.id}: no page states "${fact}"`,
      ).toBe(true);
    }
  }
});
