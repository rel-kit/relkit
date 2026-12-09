/**
 * Lists the pages and partials the inline-code rule covers: every authored `.md` and `.mdx` file
 * under `content`, including the unrouted `_setup` and `_frontend` partials. The generated API,
 * error and changelog pages and the generated `_snippets` copies are outside it.
 */
import { relative, resolve, sep } from "node:path";
import { contentFiles } from "./generation-files.js";

/**
 * Lists the covered files.
 * @param app - Docs app directory.
 * @returns Paths relative to the app, with forward slashes, sorted.
 */
export async function inlineCodePages(app: string): Promise<string[]> {
  const paths: string[] = [];
  for (const file of await contentFiles(resolve(app, "content"))) {
    const path = relative(app, file).split(sep).join("/");
    if (!/\.mdx?$/u.test(path)) continue;
    if (/^content\/(?:docs\/(?:api|changelog|errors)|_snippets)\//u.test(path)) continue;
    paths.push(path);
  }
  return paths;
}
