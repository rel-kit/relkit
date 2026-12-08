/** Checks the curated llms.txt: its size, its sections and that every link is a Markdown page. */
import { expect, test } from "bun:test";
import { readLlmsSource, renderLlmsBundle, renderLlmsIndex } from "../scripts/build-llms.js";

const source = await readLlmsSource();
const index = renderLlmsIndex(source);
const links = [...index.matchAll(/\]\(([^)\s]+)\)/gu)].map((match) => match[1] ?? "");

test("llms.txt stays under 50,000 characters", () => {
  expect(index.length).toBeLessThan(50_000);
});

test("llms.txt links only Markdown pages and no blog post", () => {
  expect(links.length).toBeGreaterThan(150);
  expect(links.filter((link) => !link.endsWith(".md"))).toEqual([]);
  expect(index).not.toContain("/blog/");
});

test("llms.txt lists the sections in navigation order with one line for error codes", () => {
  const headings = [...index.matchAll(/^## (.+)$/gmu)].map((match) => match[1]);
  expect(headings).toEqual([
    "Get started",
    "Concepts",
    "Modules",
    "Guides",
    "Error codes",
    "Reference",
  ]);
  expect(links.filter((link) => link.includes("/docs/errors"))).toHaveLength(1);
  expect(links.filter((link) => link.includes("/docs/api/")).length).toBeGreaterThanOrEqual(39);
  expect(index).toContain("`relkit deploy` is removed");
});

test("llms-full.txt bundles Get started, Concepts and Guides in navigation order", () => {
  const bundle = renderLlmsBundle(
    source,
    (route) => `---\ntitle: x\n---\n\n{/* Generated. */}\n\nBody of ${route}\n`,
  );
  expect(bundle).not.toContain("{/*");
  const routes = [...bundle.matchAll(/^Body of (.+)$/gmu)].map((match) => match[1] ?? "");
  expect(routes[0]).toBe("/docs");
  expect(routes.every((route) => /^\/(?:docs|(?:docs\/learn|guides)(?:\/.*)?)$/u.test(route))).toBe(
    true,
  );
  expect(routes.indexOf("/docs/learn/concepts")).toBeLessThan(routes.indexOf("/guides"));
  expect(bundle).not.toContain("title: x");
});
