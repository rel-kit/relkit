/**
 * Checks that every routed page's `type` frontmatter value is an allowed page type.
 * A page without `type` passes. Blume accepts any string for its built-in `type` field,
 * so this check is what rejects a misspelt or unknown page type.
 */
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { pageTypeProblem } from "../lib/page-types.js";
import { contentFiles } from "./generation-files.js";

/**
 * Lists pages whose `type` is not allowed.
 * @param content - Content root.
 * @returns One message per page with a bad type, in path order.
 */
export async function pageTypeProblems(content: string): Promise<string[]> {
  const problems: string[] = [];
  for (const file of await contentFiles(content)) {
    const path = relative(content, file).split(sep).join("/");
    if (!/\.mdx?$/u.test(path) || path.split("/").some((part) => part.startsWith("_"))) continue;
    const problem = pageTypeProblem(path, readFileSync(file, "utf8"));
    if (problem !== undefined) problems.push(problem);
  }
  return problems;
}

if (import.meta.main) {
  const problems = await pageTypeProblems(resolve(import.meta.dir, "../content"));
  if (problems.length > 0) {
    console.error(`Unknown page types:\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log("Every page type is allowed.");
}
