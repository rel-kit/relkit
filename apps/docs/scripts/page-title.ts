/** Reads the frontmatter title of a documentation page, so generated links read like the page they open. */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const app = resolve(import.meta.dir, "..");
const content = join(app, "content");
let redirects: ReadonlyMap<string, string> | undefined;

/** Finds the MDX file of a site path.
 * @param href - Site path without a fragment, such as `/docs/build/jobs`. @returns File path, if any. */
function pageFile(href: string): string | undefined {
  return [join(content, `${href.slice(1)}.mdx`), join(content, href.slice(1), "index.mdx")].find(
    (path) => existsSync(path),
  );
}

/** The title a page declares, which is the link text every generated link to it uses.
 * A moved page is found through `redirects.json`, so a catalog that still names the old URL works.
 * @param href - Site path, optionally with a fragment or trailing slash.
 * @returns The page's frontmatter title.
 * @throws When no page, or redirect to one, exists for the path. */
export function pageTitleOf(href: string): string {
  redirects ??= new Map(
    (
      JSON.parse(readFileSync(join(app, "redirects.json"), "utf8")) as {
        from: string;
        to: string;
      }[]
    ).map(({ from, to }) => [from, to]),
  );
  const path = href.replace(/[#?].*$/u, "").replace(/(.)\/$/u, "$1");
  const found = pageFile(path) ?? pageFile((redirects.get(path) ?? "").replace(/[#?].*$/u, ""));
  if (!found) throw new Error(`No page exists for ${href}; update the catalog that links to it.`);
  const match = /^title:\s*(.+)$/mu.exec(readFileSync(found, "utf8").split("\n---")[0]!);
  if (!match) throw new Error(`${found} has no title.`);
  return match[1]!.trim().replace(/^(["'])(.*)\1$/u, "$2");
}
