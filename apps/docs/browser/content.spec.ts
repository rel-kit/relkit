/** Checks served HTML, Markdown and anchors from the same authored route inventory. */
import { expect, test } from "@playwright/test";
import { readdir } from "node:fs/promises";
import { resolve } from "node:path";

test("every page serves expanded examples, sidebar icons and working internal anchors", async ({
  page,
  request,
}) => {
  // Thousands of generated reference pages: each page is parsed on its own and only its ids and
  // links are kept, so the browser never holds every document at once.
  test.setTimeout(600_000);
  const files = await readdir(resolve(import.meta.dirname, "../content"), { recursive: true });
  const routes = files
    .filter((file) => /^(docs|guides)\//.test(file) && file.endsWith(".mdx"))
    .map((file) => `/${file.replace(/\.mdx$/, "").replace(/\/index$/, "")}`);
  await page.goto("/docs");
  const pages = new Map<string, { ids: Set<string>; anchors: string[] }>();
  const failures: string[] = [];
  for (const route of routes) {
    const response = await request.get(route, { maxRedirects: 0 });
    expect(response.status(), route).toBe(200);
    const html = await response.text();
    expect(html, route).toContain("<h1");
    const markdown = await request.get(`${route}.md`);
    expect(markdown.ok(), `${route}.md`).toBe(true);
    expect(await markdown.text(), `${route}.md`).not.toMatch(/<include\b/);
    const summary = await page.evaluate(
      ({ route, html }) => {
        const document = new DOMParser().parseFromString(html, "text/html");
        const missingIcons = [...document.querySelectorAll("a.blume-nav-link")]
          .filter((link) => !link.querySelector("svg"))
          .map((link) => `${route}: missing icon for ${link.textContent}`);
        const anchors: string[] = [];
        for (const link of document.querySelectorAll("a[href]")) {
          const target = new URL(link.getAttribute("href")!, `${location.origin}${route}`);
          if (target.origin === location.origin && target.hash)
            anchors.push(`${target.pathname}${target.hash}`);
        }
        const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
        return { missingIcons, anchors, ids };
      },
      { route, html },
    );
    failures.push(...summary.missingIcons);
    pages.set(route, { ids: new Set(summary.ids), anchors: summary.anchors });
  }
  for (const [route, { anchors }] of pages) {
    for (const anchor of new Set(anchors)) {
      const [pathname, hash] = anchor.split("#") as [string, string];
      const target = pages.get(pathname);
      if (target && !target.ids.has(decodeURIComponent(hash)))
        failures.push(`${route} → ${anchor}`);
    }
  }
  expect(failures).toEqual([]);
});
