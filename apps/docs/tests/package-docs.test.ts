/** Rewrites site links for the docs copy that ships in the `relkit` package. */
import { expect, test } from "bun:test";
import {
  canonicalSite,
  packagePath,
  rewritePackageLinks,
  type LinkCounts,
  type PackageDocsLinks,
} from "../lib/package-docs.js";
import { segments } from "../scripts/build-markdown.js";

const links: PackageDocsLinks = {
  bundled: new Set(["/docs", "/docs/concepts", "/docs/learn/create-an-app", "/guides/ai"]),
  redirects: new Map([["/docs/modules/concepts", "/docs/concepts#graph"]]),
  origins: [canonicalSite],
};

/** Rewrites one page and returns the text and counts. */
function rewrite(markdown: string, from: string): { text: string; counts: LinkCounts } {
  const counts: LinkCounts = { relative: 0, site: 0 };
  return { text: rewritePackageLinks(segments(markdown), from, links, counts), counts };
}

test("maps site routes to paths inside the package docs directory", () => {
  expect(packagePath("/docs")).toBe("index.md");
  expect(packagePath("/docs/learn/create-an-app")).toBe("learn/create-an-app.md");
  expect(packagePath("/guides/ai")).toBe("guides/ai.md");
});

test("links bundled pages relatively and keeps their anchors", () => {
  const { text, counts } = rewrite(
    "See [concepts](/docs/concepts#graph), [AI](https://relkit.dev/guides/ai.md) and [home](/docs/).",
    "learn/create-an-app.md",
  );
  expect(text).toBe(
    "See [concepts](../concepts.md#graph), [AI](../guides/ai.md) and [home](../index.md).",
  );
  expect(counts).toEqual({ relative: 3, site: 0 });
});

test("follows a redirect to a bundled page and links the index file", () => {
  const { text } = rewrite(
    "[old](/docs/modules/concepts) [index](https://relkit.dev/llms.txt)",
    "index.md",
  );
  expect(text).toBe("[old](./concepts.md#graph) [index](./llms.txt)");
});

test("points pages that do not ship at the site", () => {
  const { text, counts } = rewrite(
    '[API](/docs/api/relkit#app) <img src="/inspector.jpg"> [Zod](https://zod.dev)\n\n[ref]: /docs/maturity',
    "concepts.md",
  );
  expect(text).toBe(
    '[API](https://relkit.dev/docs/api/relkit#app) <img src="https://relkit.dev/inspector.jpg"> ' +
      "[Zod](https://zod.dev)\n\n[ref]: https://relkit.dev/docs/maturity",
  );
  expect(counts).toEqual({ relative: 0, site: 3 });
});

test("leaves fenced code and inline code spans as written", () => {
  const markdown = "`[a](/docs/concepts)`\n\n```md\n[b](/docs/concepts)\n```\n";
  expect(rewrite(markdown, "index.md").text).toBe(markdown);
});
