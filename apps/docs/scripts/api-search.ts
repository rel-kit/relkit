/** The search frontmatter every generated reference page carries. */

/** Frontmatter lines for a generated reference page. Reference is searchable, at 0.3 of a guide's
 * relevance (Blume multiplies a page's score by `boost`), so a task query finds a guide first. */
export const referenceSearch = "search:\n  boost: 0.3";
