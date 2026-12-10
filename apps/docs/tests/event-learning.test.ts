import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { eventGuideGroup } from "../scripts/event-guide-catalog.js";
import { generateGuides, renderRelated } from "../scripts/generate-guides.js";
import { guideGroups, guideRelations } from "../scripts/guide-catalog.js";
import { getCliHelpModel } from "@relkit/cli/help";

test("emits related pages and no folder navigation metadata", async () => {
  const output = new Map<string, string>();
  await generateGuides(
    resolve(import.meta.dir, "../../.."),
    resolve(import.meta.dir, "../content"),
    getCliHelpModel("test"),
    async (path, value) => {
      output.set(path, value);
    },
  );

  // The explicit sidebar (scripts/sidebar-catalog.ts) is the only navigation: no folder metadata.
  expect([...output.keys()].filter((path) => /(?:^|\/)meta\.(?:ts|json)$/u.test(path))).toEqual([]);
  for (const page of eventGuideGroup.pages) {
    expect(output.has(`_snippets/generated/related/docs-build-events-${page}.mdx`)).toBe(true);
  }
  const lastHttpPage = guideRelations.find(({ path }) => path === "docs/build/routes/openapi")!;
  expect(renderRelated(lastHttpPage)).not.toContain("Next step");
});

test("keeps section headings for the Events guides' right-side table of contents", async () => {
  for (const page of ["define", "consume"]) {
    const source = await Bun.file(
      resolve(import.meta.dir, `../content/docs/build/events/${page}.mdx`),
    ).text();
    expect(source).toContain("/_snippets/generated/related/");
  }
});

test("introduces the Events API and shows subscribers before the existing-app tutorial", async () => {
  const content = resolve(import.meta.dir, "../content/docs/build/events");
  const overview = await Bun.file(resolve(content, "index.mdx")).text();
  expect(overview).toContain("title: Events");
  for (const api of ["defineEvent", "defineFunction", "defineEventFunction"]) {
    expect(overview).toContain(`\`${api}\``);
  }
  expect(overview).toContain("/docs/build/events/define");
  expect(overview).toContain("/inspector-event-subscribers.jpg");
  expect(
    await Bun.file(resolve(import.meta.dir, "../public/inspector-event-subscribers.jpg")).exists(),
  ).toBe(true);

  const definition = await Bun.file(resolve(content, "define.mdx")).text();
  expect(definition).toContain("title: Define and publish an event");
  expect(definition).toContain("Use `defineEvent`");
  expect(definition).toMatch(/<include\s+source=/);
  expect(definition).toContain("apps/docs/examples/events/order-created.event.ts");
  expect(definition).toContain("bun run check");
  expect(definition).not.toContain("<ImageZoom");

  const tutorial = await Bun.file(
    resolve(import.meta.dir, "../content/guides/events/react-to-order-events.mdx"),
  ).text();
  expect(tutorial).toContain("existing RelKit app");
  expect(tutorial).not.toContain("create-relkit");
  expect(tutorial).not.toContain("cp .env");
  expect(tutorial).toContain("src/routes/orders/route.ts");
  expect(tutorial).toContain("order.confirmation.requested");
});
