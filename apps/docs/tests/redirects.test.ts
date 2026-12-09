/** Checks that every URL in the December 2026 snapshot still reaches a page in one hop. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { pageUrl } from "../lib/docs-inventory.js";
import { redirectProblems } from "../lib/redirect-check.js";
import { markdownFiles } from "./documentation-fixture.js";

const app = resolve(import.meta.dir, "..");

/**
 * Lists the site paths the docs app routes: content pages outside the `_` partial folders, and the
 * static Astro pages under `pages`.
 * @returns Routed site paths.
 */
async function routedPages(): Promise<Set<string>> {
  const routed = new Set<string>();
  for (const file of await markdownFiles(resolve(app, "content"))) {
    const path = relative(app, file).split(sep).join("/");
    if (path.split("/").some((part) => part.startsWith("_"))) continue;
    routed.add(pageUrl(path));
  }
  for (const file of new Bun.Glob("**/*.astro").scanSync(resolve(app, "pages"))) {
    if (file.includes("[")) continue;
    routed.add(`/${file.replace(/\.astro$/u, "").replace(/(?:^|\/)index$/u, "")}`);
  }
  return routed;
}

test("every snapshot URL is a page or redirects to one, with no chains", async () => {
  const snapshot = readFileSync(resolve(app, "data/url-snapshot-2026-12.txt"), "utf8")
    .split("\n")
    .filter(Boolean);
  const redirects = (await import("../redirects.json")).default;
  expect(snapshot.length).toBeGreaterThan(700);
  expect(redirectProblems(snapshot, redirects, await routedPages())).toEqual([]);
});

test("a missing page, a chain and a dead target are each reported", () => {
  const routed = new Set(["/docs/new"]);
  expect(redirectProblems(["/docs/old"], [], routed)).toEqual([
    "/docs/old: no page and no redirect.",
  ]);
  expect(
    redirectProblems(
      ["/docs/old"],
      [
        { from: "/docs/old", to: "/docs/middle" },
        { from: "/docs/middle", to: "/docs/new" },
      ],
      routed,
    ),
  ).toEqual([
    "/docs/old: redirects to /docs/middle, which redirects again; point it at the final URL.",
  ]);
  expect(redirectProblems([], [{ from: "/docs/old", to: "/docs/gone#part" }], routed)).toEqual([
    "/docs/old: redirects to /docs/gone#part, which is not a page.",
  ]);
  expect(
    redirectProblems(["/docs/old"], [{ from: "/docs/old", to: "/docs/new#part" }], routed),
  ).toEqual([]);
});
