/**
 * Markdown forms for the JSX that Blume's built-in serializers leave as written: the docs index
 * hero and the HTML wrappers authored pages use for layout. Each keeps its readable content and
 * drops the markup, so a page's `.md` twin holds no `<div` or `className=`.
 */
import type { ComponentMarkdown } from "blume";

/** Keeps a wrapper's content and drops the wrapper. */
const contentOnly: ComponentMarkdown = ({ children }) => children;

/** A link becomes a Markdown link; an anchor target without `href` has no Markdown form. */
const link: ComponentMarkdown = ({ children, props }) =>
  typeof props.href === "string" ? `[${children.trim()}](${props.href})` : "";

/** Serializers by JSX name, for `agents.markdownComponents` in `blume.config.ts`. */
export const markdownComponents: Record<string, ComponentMarkdown> = {
  DocsHero: contentOnly,
  a: link,
  div: contentOnly,
  p: contentOnly,
};
