# Components

The component guide is `apps/docs/page-templates/components.md`. Read it before you add, change or
remove a component in a page. It holds:

- the catalog: one component per content shape, each with its status against the installed Blume
  version (verified, web only or not available) and what its Markdown output contains;
- one correct example per component;
- the rules for required content, `Tabs`, tables and `Visibility`.

The short form:

- Pick the component from the shape of the content. Add none where no shape calls for it.
- Required content stays visible: no numbered step, warning or prerequisite inside `Accordion`,
  `Expandable` or a tab that is not shown first.
- `Tabs` hold alternatives only.
- A comparison stays a pipe table. A table of options with a type and a default becomes a
  `TypeTable`.
- A component marked web only does not carry content a reader needs: `AutoTypeTable`, and `Diff`
  when it reads its sides from files.
- Confirm a component's props in `apps/docs/node_modules/blume/docs/content/components.mdx`.

From `apps/docs`, `bun run check:components` checks these rules and
`bun run scripts/component-usage.ts` lists the components each page uses and the tables, code
blocks, file layouts and before-and-after pairs a component fits better. The `components` column of
`apps/docs/data/docs-inventory.csv` holds those flags for each page.
