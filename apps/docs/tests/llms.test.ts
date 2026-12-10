/** Checks the curated llms.txt: its size, its sections and that every link is a Markdown page. */
import { expect, test } from "bun:test";
import {
  readLlmsSource,
  renderApiLlms,
  renderLlmsBundle,
  renderLlmsIndex,
} from "../scripts/build-llms.js";

const source = await readLlmsSource();
const index = renderLlmsIndex(source);
const links = [...index.matchAll(/\]\(([^)\s]+)\)/gu)].map((match) => match[1] ?? "");

test("llms.txt stays under 50,000 characters", () => {
  expect(index.length).toBeLessThan(50_000);
});

const apiIndex = renderApiLlms(source);
const apiLinks = [...apiIndex.matchAll(/\]\(([^)\s]+)\)/gu)].map((match) => match[1] ?? "");

test("llms.txt links only Markdown pages, the API index and no blog post", () => {
  expect(links.length).toBeGreaterThan(100);
  expect(
    links.filter((link) => !link.endsWith(".md") && !link.endsWith("/docs/api/llms.txt")),
  ).toEqual([]);
  expect(index).not.toContain("/blog/");
});

test("llms.txt lists the sections in navigation order with one line for error codes", () => {
  const headings = [...index.matchAll(/^## (.+)$/gmu)].map((match) => match[1]);
  expect(headings).toEqual([
    "Getting started",
    "The basics",
    "Digging deeper",
    "Guides",
    "Error codes",
    "Reference",
  ]);
  expect(links.filter((link) => link.includes("/docs/errors"))).toHaveLength(1);
  expect(links.filter((link) => link.endsWith("/docs/api/llms.txt"))).toHaveLength(1);
  expect(links.filter((link) => link.includes("/docs/api/") && link.endsWith(".md"))).toEqual([]);
  expect(index).toContain("`relkit deploy` is removed");
});

test("llms-full.txt bundles Getting started, Core concepts and Guides in navigation order", () => {
  const bundle = renderLlmsBundle(
    source,
    (route) => `---\ntitle: x\n---\n\n{/* Generated. */}\n\nBody of ${route}\n`,
  );
  expect(bundle).not.toContain("{/*");
  const routes = [...bundle.matchAll(/^Body of (.+)$/gmu)].map((match) => match[1] ?? "");
  expect(routes[0]).toBe("/docs");
  expect(
    routes.every((route) =>
      // Core concepts holds the glossary.
      /^\/(?:docs|docs\/glossary|(?:docs\/learn|docs\/concepts|guides)(?:\/.*)?)$/u.test(route),
    ),
  ).toBe(true);
  expect(routes.indexOf("/docs/concepts")).toBeLessThan(routes.indexOf("/guides"));
  expect(bundle).not.toContain("title: x");
});

test("the API index lists every reference page, nested, with Markdown links", () => {
  const routes = [...source.pages.keys()].filter(
    (route) => route.startsWith("/docs/api/") && route !== "/docs/api/llms",
  );
  expect(routes.length).toBeGreaterThan(2000);
  expect(apiLinks).toHaveLength(routes.length + (source.pages.has("/docs/api") ? 1 : 0));
  expect(apiLinks.filter((link) => !link.endsWith(".md"))).toEqual([]);
  expect(apiIndex).not.toContain("/blog/");
  for (const route of [
    "/docs/api/jobs",
    "/docs/api/jobs/definejob",
    "/docs/api/cli",
    "/docs/api/cli/doctor",
    "/docs/api/configuration-file",
    "/docs/api/inspector-protocol",
  ])
    expect(
      apiLinks.some((link) => link.endsWith(`${route}.md`)),
      route,
    ).toBe(true);
  expect(apiLinks.filter((link) => link.includes("/docs/api/cli/"))).toHaveLength(18);
  expect(apiIndex).toMatch(/^## Jobs API$/mu);
});
