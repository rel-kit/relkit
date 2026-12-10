/** Keeps the glossary page equal to the vocabulary data and linked to a page that explains each term. */
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Schema } from "effect";

const root = resolve(import.meta.dir, "..");
const Vocabulary = Schema.Struct({
  terms: Schema.Array(Schema.Struct({ term: Schema.String, definition: Schema.String })),
});
const vocabulary = Schema.decodeUnknownSync(Schema.fromJsonString(Vocabulary))(
  readFileSync(resolve(root, "data/vocabulary.json"), "utf8"),
);
const glossary = readFileSync(resolve(root, "content/docs/glossary.mdx"), "utf8");
/** The terms the documentation plan requires, whatever else the vocabulary adds. */
const required = [
  "application",
  "descriptor",
  "function",
  "schema",
  "service",
  "domain",
  "route",
  "event",
  "task",
  "job",
  "agent",
  "tool",
  "cache",
  "bucket",
  "channel",
  "client",
  "provider",
  "integration",
  "adapter",
  "binding",
  "template",
  "Inspector",
  "Core",
  "Labs",
];

test("the vocabulary defines every required term", () => {
  const terms = vocabulary.terms.map(({ term }) => term);
  for (const term of required) expect(terms, term).toContain(term);
});

test("every vocabulary term has one glossary entry that links to an existing page", () => {
  for (const { term, definition } of vocabulary.terms) {
    const heading = `## ${term[0]!.toUpperCase()}${term.slice(1)}`;
    const start = glossary.indexOf(`${heading}\n`);
    expect(start, term).toBeGreaterThanOrEqual(0);
    const next = glossary.indexOf("\n## ", start + 1);
    const entry = glossary.slice(start, next < 0 ? undefined : next);
    expect(entry, term).toContain(definition);
    const route = /\]\((\/docs\/[^)#]+)\)/u.exec(entry)?.[1];
    expect(route, term).toBeDefined();
    const page = resolve(root, `content${route}`);
    expect(existsSync(`${page}.mdx`) || existsSync(`${page}/index.mdx`), `${term}: ${route}`).toBe(
      true,
    );
  }
});
