/**
 * Registers the docs index hero, the Labs badge shown above pages that set `labs: true`,
 * and the sidebar that remembers which groups the reader opened.
 */
import { defineComponents } from "blume";

export default defineComponents({
  mdx: { DocsHero: "./components/docs-hero.astro" },
  layout: { PageHeader: "./components/labs-badge.astro", Sidebar: "./components/sidebar.astro" },
});
