# Components by content shape

Each content shape has one component built for it. Pick the component from the shape of the
content, not from what would look richer. Nothing a reader needs may be hidden from people or from
the Markdown that coding agents read.

Every row was checked against Blume 2.2.5, the installed version, on 8 December 2026: the
component exists in `node_modules/blume/docs/content/components.mdx`, and a scratch page was run
through the conversion Blume uses for each page's `.md` URL. Check a component again when Blume is
upgraded.

Status:

- **Verified**: the Markdown output holds everything the component shows.
- **Web only**: the Markdown output drops content or keeps the raw tag. Do not use it for content
  a reader needs.
- **Not available**: the installed version does not have it.

No component in this list is "Not available" in Blume 2.2.5.

## Rules

- Required content is always visible. `Accordion`, `Expandable` and every tab that is not shown
  first hold optional or alternative content only: no numbered step, no warning and no
  prerequisite.
- Use `Tabs` only for alternatives, such as provider setups. Required steps stay visible in order,
  and every alternative stays in the Markdown output.
- A comparison across items stays a pipe table. Do not convert a table because a richer component
  exists.
- A table of options with a type and a default is a `TypeTable`.
- Add a component only where the page has the content shape that calls for it. The page shape in
  `apps/docs/CONTRIBUTING.md` ("Shape and voice") needs few: plain `##` numbered headings, code,
  pipe tables and bullets carry most pages.
- `Visibility` is for navigation aids and decoration. A fact appears in both outputs.
- Give navigation groups, overview cards and every page's sidebar entry a meaningful Lucide icon.
  Blume expects lowercase names such as `hard-drive` and `shield-check`; the navigation generator
  converts the catalog's icon names.
- Keep prose, commands, examples and link destinations when you change how a page is presented.

`bun run check:components` checks the first four rules. A step, warning or prerequisite in a
collapsed component or a later tab fails the check, and so does a `Tabs` group with fewer than two
tabs. An option table is a warning until the Phase 2 pages are converted, then an error.

## Catalog

| Content shape                                       | Component                                  | Status                   | In the Markdown output                                                                  |
| --------------------------------------------------- | ------------------------------------------ | ------------------------ | --------------------------------------------------------------------------------------- |
| Ordered procedure                                   | `Steps`, `Step`                            | Verified                 | A numbered list; each step's `title` in bold, then its content. The `icon` is dropped   |
| Prerequisite, note, warning                         | `Callout`                                  | Verified                 | A blockquote with the `title` in bold. The `type` is dropped, so say "Warning" in words |
| Choice of destinations                              | `CardGroup`, `Card`                        | Verified                 | Each card's title as a bold link, then its body                                         |
| Visual chooser, such as the five templates          | `Tile` in `Columns`                        | Verified                 | The title as a bold link, then the `description`. The visual child is dropped           |
| Alternative setups with prose, such as providers    | `Tabs`, `Tab`                              | Verified                 | Every tab, each under its title in bold                                                 |
| One section that differs by audience or template    | `View`                                     | Verified                 | Every view, each under its title in bold                                                |
| The same code in variants                           | `CodeGroup`                                | Verified                 | Every code block, with its title                                                        |
| File and folder layout                              | `FileTree`, or `Tree`                      | Verified                 | A nested list of names                                                                  |
| Before and after code                               | `Diff` with `old` and `new`, or `patch`    | Verified                 | "Before" and "After" code blocks, or one `diff` block                                   |
| Before and after code from two files                | `Diff` with `before` and `after`, or `src` | Web only                 | The raw `<Diff>` tag, without the code                                                  |
| Options, props, config keys                         | `TypeTable`                                | Verified                 | A pipe table: Prop, Type, Default, Description                                          |
| The same, generated from a TypeScript type          | `AutoTypeTable`                            | Web only                 | The raw `<AutoTypeTable>` tag, without the rows                                         |
| HTTP request and response fields                    | `ParamField`, `ResponseField`              | Verified                 | A list item per field: name, location, type, flags, then the description                |
| HTTP request and response samples                   | `RequestExample`, `ResponseExample`        | Verified                 | The code blocks, with their titles                                                      |
| Status label: Labs, Since, Deprecated, Removed      | `Badge`                                    | Verified                 | The label text. The `variant` and the `tooltip` are dropped                             |
| Glossary term on first use                          | `Tooltip`                                  | Verified                 | The term, then the headline and the tip in brackets. The `cta` link is dropped          |
| One optional detail                                 | `Expandable`                               | Verified                 | The `title` in bold, then the content, open                                             |
| Several optional details                            | `Accordion`, `AccordionItem`               | Verified                 | Each item's `title` in bold, its `description`, then the content, open                  |
| Screenshot with a caption                           | `Frame`                                    | Verified                 | The `hint`, the image, then the `caption`                                               |
| Set-aside supporting content                        | `Panel`                                    | Verified                 | The `title` in bold, then the content                                                   |
| Side-by-side blocks                                 | `Columns`, `Column`                        | Verified                 | The content of each column, in order                                                    |
| Live preview of an example with its source          | `Component`                                | Verified from the source | The example's source as a code block. No `*.preview.*` example exists yet to run it on  |
| A prompt to copy into a coding agent                | `Prompt`                                   | Verified                 | The `description` in bold, then the prompt as a blockquote                              |
| Content for the web only or for agent Markdown only | `Visibility`                               | Verified                 | `for="agents"` content is kept; `for="web"` content is removed                          |
| Comparison across items                             | Pipe table                                 | Verified                 | The table, unchanged                                                                    |
| Code from a tested example file                     | `include` with `source`                    | Verified                 | A fenced block in the file's language, titled with the file path                        |
| The hero on the docs index                          | `DocsHero`, a RelKit component             | Verified                 | Its content. The decoration is dropped                                                  |
| Layout wrappers in JSX                              | `div`, `p`, `a`                            | Verified                 | The content. An `a` with `href` becomes a link; an anchor target is dropped             |

Not planned for use, because no content calls for them: `YouTube` (a link in Markdown), `Color`
(a list of names and values), `GithubInfo` (a link), `Icon` (dropped from Markdown) and
`CodeBlock` (a code block; a fence does the same in a page).

What the two "Web only" rows mean in practice:

- `Diff`: pass the two sides inline with `old` and `new`, or pass `patch`. Do not point it at
  files.
- `AutoTypeTable`: a generated page writes the rows as a `TypeTable` or a pipe table at
  generation time. Do not ship an `AutoTypeTable` tag for content a reader needs.

`lib/markdown-components.ts` gives `DocsHero` and the JSX wrappers their Markdown form through
`agents.markdownComponents`. After the build, `scripts/build-markdown.ts` removes MDX comments and
the `[#anchor]` suffix of headings from every `.md` twin, and starts its body with one line that
names the docs index, `llms.txt`. `tests/markdown-parity.test.ts` compares the headings and code
blocks of a sample of twins with their HTML pages; add a page to its sample when a component is
first used.

Two more limits found in the output:

- An expression in a component's children, such as `<Badge>{frontmatter.status}</Badge>`, stays
  as written in Markdown. Write the text itself.
- A `Callout` loses its type and a `Badge` its colour. The words must carry the meaning: title a
  warning "Warning", and write "Labs" or "Deprecated" in the badge.

## Examples

### Steps

Use `Steps` only for a long procedure where the reader must not lose their place, such as a
setup partial. A how-to with two or three steps uses plain `## 1. Step [#anchor]` headings. Keep
the numbered heading and its anchor inside each step, and use an icon marker so the number does
not appear twice. Keep reference sections outside `Steps`.

```mdx
<Steps>
<Step icon="terminal">

## 1. Start the server [#start-the-server]

Run `bun run dev` in the app directory.

</Step>
</Steps>
```

### Callout

Rare. A page has no "Before you begin" callout: a `Needs:` line after line one says what the task
needs. A caveat about data loss, an auth bypass or a leaked secret is the first "Good to know"
bullet. Keep a callout for a warning that must interrupt a long procedure, and say "Warning" in
its title.

```mdx
<Callout type="warning" title="Warning: deletes data" icon="triangle-alert">
  `relkit db reset` drops every table in the local database.
</Callout>
```

### CardGroup and Card

For choices and related destinations: index pages, Next and Related blocks. Keep an inline link
inside a card only when the card has no `href`; do not nest a link in a linked card.

```mdx
<CardGroup cols={2}>
  <Card title="Define a cache" href="/docs/build/cache/define" icon="database">
    Choose keys, values and expiry.
  </Card>
</CardGroup>
```

### Tile in Columns

One tile per option, with what the option contains in `description`.

```mdx
<Columns cols={2}>
  <Column>
    <Tile title="minimal" description="One route and one service." href="/docs/learn/installation">
      <Icon icon="box" size={28} />
    </Tile>
  </Column>
</Columns>
```

### Tabs

Alternatives only. The first tab is the default; the reader of the page must not need a later tab.

```mdx
<Tabs>
  <Tab title="Postgres">Import `postgres` from `@relkit/postgres`.</Tab>
  <Tab title="MySQL">Import `mysql` from `@relkit/mysql`.</Tab>
</Tabs>
```

### View

Use `View` when most of the page changes with the choice, and `Tabs` when one part does.

```mdx
<View title="React" icon="braces">

## Install the client

</View>
```

### CodeGroup

For the same code in variants, such as the backend and the frontend of one route. Each block stays
a source include or a fence with a title. A frontend companion from `content/_frontend` brings its
own titled block.

```mdx
<CodeGroup>

<include
  source="templates/default/v1/api/src/routes/orders/route.ts"
  lang="ts"
  meta='title="src/routes/orders/route.ts"'
>
  /_snippets/source/templates/default/v1/api/src/routes/orders/route.ts
</include>

<include>/_frontend/create-order.mdx</include>

</CodeGroup>
```

### FileTree and Tree

`FileTree` wraps a Markdown list. `Tree` takes `Tree.Folder` and `Tree.File` when a folder needs
`defaultOpen`.

```mdx
<FileTree>

- src/
  - routes/
  - services/
    - orders/
      - service.ts
- relkit.config.ts

</FileTree>
```

### Diff

For upgrade guides and tutorial steps that edit a file. Pass both sides inline.

```mdx
<Diff
  lang="ts"
  old={`import { z } from "relkit/schema";`}
  new={`import { s } from "relkit/schema";`}
/>
```

### TypeTable

For options, props and config keys. Replaces a pipe table with option, type and default columns.

```mdx
<TypeTable
  type={{
    ttl: { type: "number", required: true, description: "Seconds an entry is kept." },
    connection: { type: "string", default: '"default"', description: "Cache entry to use." },
  }}
/>
```

### ParamField, ResponseField, RequestExample and ResponseExample

For route pages and guides that call an endpoint.

````mdx
<ParamField path="orderId" type="string" required>
  The order's ID.
</ParamField>

<ResponseField name="status" type="string">
  The order's status.
</ResponseField>

<RequestExample>

```sh title="cURL"
curl http://localhost:3000/orders/ord_1
```

</RequestExample>
````

### Badge

One meaning per variant: `warning` for Labs, `danger` for Deprecated and Removed, the default for
Since. A page with `labs: true` gets its Labs badge from the layout; do not add a second one.

```mdx
<Badge variant="warning">Labs</Badge>
```

### Tooltip

For a glossary term on its first use on a page. Take `tip` from `data/vocabulary.json`.

```mdx
A <Tooltip tip="A typed declaration that RelKit reads when it builds your app." headline="Descriptor">descriptor</Tooltip> names one thing in your app.
```

### Expandable and Accordion

Optional detail only, such as reference and source links. `Expandable` holds one; `Accordion`
holds several `AccordionItem`s.

```mdx
<Expandable title="Why the cache key has two parts">Optional background.</Expandable>

<Accordion>
  <AccordionItem title="Source files">Links to the example's files.</AccordionItem>
</Accordion>
```

### Frame

For Inspector and dashboard screenshots. Write alt text; the caption does not replace it. The
image path below is an illustration.

```mdx
<Frame caption="The Inspector's Traces view.">
  <img src="/images/inspector-traces.png" alt="A list of traces with their duration and status" />
</Frame>
```

### Panel

Supporting content set aside from the main flow. Use it sparingly, and never for a warning.

```mdx
<Panel title="Good to know">The cache is empty after `docker compose down -v`.</Panel>
```

### Component

A live preview with its source. Only files that match `examples/**/*.preview.*` are previews, and
each supplies its own providers and a default component export. `path` is the file's location
under `examples`, without its extension. The path below is an illustration; no preview file
exists yet.

```mdx
<Component path="orders/list.preview" />
```

### Prompt

For workflow pages only. The prompt is the body; the visible label is `description`.

```mdx
<Prompt description="Add a route to this app." actions={["copy"]}>
  Add a GET /status route to this RelKit app and run `bun run check`.
</Prompt>
```

### Visibility

Navigation aids and decoration only.

```mdx
<Visibility for="agents">The full page list is at /llms.txt.</Visibility>
```

### Pipe table

A comparison across items stays a table.

```md
| Provider | Runs locally | Needs an account |
| -------- | ------------ | ---------------- |
| Inngest  | Yes          | No               |
```
