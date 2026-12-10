/** Configures the documentation shell; the custom homepage owns its existing React layout. */
import { defineConfig } from "blume";
import { cloudflare } from "blume/deploy";
import { Schema } from "effect";
import { blogCategories, blogIllustrations } from "./components/blog/posts.js";
import { markdownComponents } from "./lib/markdown-components.js";
import redirects from "./redirects.json";
import { documentationSidebar } from "./scripts/generate-navigation.js";

const sans = { name: "Geist", variants: [{ src: "./public/fonts/geist-latin.woff2" }] };
const mono = { name: "Geist Mono", variants: [{ src: "./public/fonts/geist-mono-latin.woff2" }] };
const site = process.env.RELKIT_DOCS_SITE ?? "https://relkit.dev";

export default defineConfig({
  title: "RelKit",
  logo: "/logo.svg",
  // Every page has a `.md` twin, linked from its head with `rel="alternate"`. `scripts/build-markdown.ts`
  // cleans the twins after the build; `markdownComponents` gives the hero and HTML wrappers a form.
  agents: {
    llmsTxt: true,
    markdownComponents,
  },
  // The page actions beside the outline: Copy as Markdown is always on; Open in chat is kept on here.
  ai: { openInChat: true },
  description: "The TypeScript backend framework where you write the business logic.",
  // `labs: true` marks a Labs feature page: a badge above the article and beside its sidebar row.
  // `prerequisites` lists what "Before you begin" needs; `since` is the first version with the feature.
  // The page type (`type`) and `related` are Blume's own fields: `scripts/check-page-types.ts`
  // restricts `type` to the values in `lib/page-types.ts`.
  frontmatter: {
    extend: {
      labs: Schema.toStandardSchemaV1(Schema.UndefinedOr(Schema.Boolean)),
      prerequisites: Schema.toStandardSchemaV1(Schema.UndefinedOr(Schema.Array(Schema.String))),
      since: Schema.toStandardSchemaV1(
        Schema.UndefinedOr(Schema.String.check(Schema.isPattern(/^\d+\.\d+\.\d+$/))),
      ),
    },
  },
  content: {
    root: "content",
    exclude: ["generated/**"],
    types: {
      // `featured` leads /blog, `category` drives its tabs, `illustration` picks the line art.
      blog: {
        facets: ["category"],
        frontmatter: {
          featured: Schema.toStandardSchemaV1(Schema.UndefinedOr(Schema.Boolean)),
          category: Schema.toStandardSchemaV1(
            Schema.Literals(Object.keys(blogCategories) as [keyof typeof blogCategories]),
          ),
          illustration: Schema.toStandardSchemaV1(
            Schema.UndefinedOr(Schema.Literals(blogIllustrations)),
          ),
        },
      },
    },
  },
  // Backend-dependent source snippets must not become standalone live previews.
  examples: "examples/**/*.preview.*",
  github: { owner: "rel-kit", repo: "relkit", dir: "apps/docs" },
  react: { compiler: false },
  theme: {
    accent: { light: "#111216", dark: "#f7f7f8" },
    background: { light: "#fafafa", dark: "#0d0e10" },
    mode: "system",
    fonts: { display: sans, body: sans, mono },
  },
  navigation: {
    // The root tab owns every group the other tabs do not: the whole Docs sidebar, guides included.
    tabs: [
      { label: "Docs", path: "/", href: "/docs" },
      { label: "API reference", path: "/docs/api" },
      { label: "Blog", path: "/blog" },
      { label: "Changelog", path: "/docs/changelog" },
    ],
    actions: [{ label: "GitHub", href: "https://github.com/rel-kit/relkit" }],
    sidebar: { display: "flat", items: documentationSidebar },
  },
  search: {
    indexing: { includeCodeBlocks: true },
    popular: [
      { label: "Quickstart", href: "/docs/learn/create-an-app" },
      { label: "Buckets", href: "/docs/build/buckets" },
      { label: "Upload product images", href: "/guides/storage/upload-product-images" },
    ],
  },
  feedback: false,
  redirects: redirects.map(({ from, to }) => ({ from, to, status: 301 })),
  // Cloudflare Workers serves the static build.
  deployment: cloudflare({ site, output: "static" }),
});
