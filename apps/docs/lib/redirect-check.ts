/**
 * Checks that every URL the site has published still reaches a page in one hop: each URL in a
 * snapshot is a routed page or the `from` of a redirect whose `to` is a routed page.
 */

/** One entry of `redirects.json`. */
export interface Redirect {
  readonly from: string;
  readonly to: string;
}

/**
 * The page part of a site path, without its `#anchor`.
 * @param path - Site path, such as `/docs/learn/local-development#verify-changes`.
 * @returns The path without the anchor.
 */
function page(path: string): string {
  return path.split("#")[0]!;
}

/**
 * Lists every snapshot URL that no longer resolves and every redirect that chains or dead-ends.
 * @param snapshot - Published URLs, one site path each.
 * @param redirects - Entries of `redirects.json`.
 * @param routed - Site paths of the pages the site routes today.
 * @returns One message per problem; empty when every old URL reaches a page in one hop.
 */
export function redirectProblems(
  snapshot: readonly string[],
  redirects: readonly Redirect[],
  routed: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  const targets = new Map<string, string>();
  for (const { from, to } of redirects) {
    if (targets.has(from)) problems.push(`${from}: more than one redirect.`);
    targets.set(from, to);
  }
  for (const { from, to } of redirects) {
    if (routed.has(from)) problems.push(`${from}: redirect hides a routed page.`);
    if (targets.has(page(to)))
      problems.push(
        `${from}: redirects to ${to}, which redirects again; point it at the final URL.`,
      );
    else if (!routed.has(page(to)))
      problems.push(`${from}: redirects to ${to}, which is not a page.`);
  }
  for (const url of snapshot) {
    if (!routed.has(url) && !targets.has(url)) problems.push(`${url}: no page and no redirect.`);
  }
  return problems;
}
