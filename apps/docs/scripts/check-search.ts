/** Checks Blume's expanded search documents: guides stay findable and each listed API name reaches its reference page. */
import { resolve } from "node:path";
import { scanProject } from "blume/core/project-graph.ts";
import { buildSearchDocuments } from "blume/search/documents.ts";
import { Effect } from "effect";
import config from "../blume.config.js";

await Effect.runPromise(
  Effect.tryPromise(async () => {
    const project = await scanProject(resolve(import.meta.dir, ".."), { mode: "build" });
    const documents = await buildSearchDocuments(project);
    for (const document of documents) {
      if (!document.title.trim() || !document.description.trim())
        throw new Error(`Search metadata is missing: ${document.route}`);
    }
    const corpus = documents
      .map(({ title, description, content }) => `${title}\n${description}\n${content}`)
      .join("\n");
    const isReference = (route: string) => /^\/docs\/api\//u.test(route);
    // A reference page answers an API name when it is the symbol's own page, titled with the name.
    for (const name of [
      "defineRoute",
      "defineEventFunction",
      "defineAgent",
      "defineBucket",
      "defineConstants",
      "definePrompt",
      "RelkitClientProvider",
      "useJobTrigger",
      "useChannel",
      "useRelkitClient",
      "defineProviderAdapter",
      "createTestBucketFake",
      "normalizeCreateOptions",
    ]) {
      const page = documents.find(
        ({ route, title }) =>
          isReference(route) && (title === name || title.startsWith(`${name} (`)),
      );
      if (!page) throw new Error(`Search has no reference page for: ${name}`);
    }
    for (const term of [
      "relkit add route",
      "Call your API from React",
      "@relkit/client/server",
      "Scalar",
    ]) {
      if (!corpus.includes(term)) throw new Error(`Search corpus is missing: ${term}`);
    }
    if (
      !config.search ||
      !("indexing" in config.search) ||
      config.search.indexing?.includeCodeBlocks !== true
    ) {
      throw new Error("Native search must index code symbols and commands.");
    }
    console.log(
      `Validated ${documents.length} searchable documents, ${documents.filter(({ route }) => isReference(route)).length} of them reference pages.`,
    );
  }),
);
