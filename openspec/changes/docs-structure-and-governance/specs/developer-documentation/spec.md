# developer-documentation Delta

## ADDED Requirements

### Requirement: Documentation sections follow the reader's task

The documentation SHALL show its authored pages in one Docs sidebar in reader order: the Getting started
group (Introduction, Quickstart, Installation, Project structure, Coding agents, then the Orders tutorial
as a nested group), then four sections, each a plain heading over collapsible groups: The basics, Digging
deeper, Develop and ship, and More. One page SHALL serve one reader goal.

#### Scenario: A reader looks for how to run an app

- **WHEN** a reader wants to start, test, inspect or deploy an application
- **THEN** the pages are under Develop and ship, and the capability pages link to them instead of repeating them

#### Scenario: A reader upgrades between releases

- **WHEN** a reader moves from one release to the next
- **THEN** the Upgrading group under More holds one Upgrade page for that release, newest first, with the breaking changes shown before and after

### Requirement: The Docs sidebar holds every page once

Only Getting started SHALL start open. An integration page SHALL sit under its topic, after the topic's
own pages; every testing page SHALL sit in the Testing group; the guides SHALL form one flat list. Every
authored page SHALL appear exactly once, with a label of at most three words. The header SHALL link Docs,
API reference, Blog and Changelog; the API reference and the changelog keep their own sidebars.

#### Scenario: A reader opens the docs

- **WHEN** a reader opens `/docs`
- **THEN** only Getting started is open, every other group is collapsed, and the group that holds a page opens when the reader lands on that page

#### Scenario: A page is missing from the sidebar

- **WHEN** an authored page appears in the sidebar twice or not at all
- **THEN** the docs tests fail and name the page

### Requirement: Sidebar groups open in place and are remembered

Every group SHALL open in place, in the same list, never as a separate sub-menu; its chevron SHALL point
down while closed and up while open. The sidebar SHALL remember, per browser tab, the groups a reader
opened or closed and its scroll position, and restore both before it paints; the current page's group
SHALL always be open.

#### Scenario: A reader opens a group and moves on

- **WHEN** a reader opens Routes by hand on `/docs`, opens a page in another group and goes back
- **THEN** Routes is still open, the list is where the reader left it, and a group the reader closed by hand stays closed unless it holds the current page

#### Scenario: A reader has JavaScript off

- **WHEN** a page loads without JavaScript
- **THEN** every group's rows are in the page, Getting started and the current page's group are open, and the others can be opened in place

### Requirement: Every page declares one page type

Every routed page outside the blog SHALL declare one `type` from the list `quickstart`, `tutorial`,
`how-to`, `concept`, `overview`, `reference`, `troubleshooting`, `upgrade`, `index` and `project`, and SHALL
follow that type's template. Pages SHALL have at least 20 lines unless they are index pages or carry a
recorded reason. A page SHALL show TypeScript through an include of a tested example, or mark the fence as
illustrative.

#### Scenario: A page has no or an unknown type

- **WHEN** a routed page omits `type` or uses a value outside the list
- **THEN** `bun run check` in `apps/docs` fails and names the page

#### Scenario: A page pastes an untested code block

- **WHEN** an authored page has a `ts` or `tsx` fence that is neither an include nor marked illustrative
- **THEN** `bun run check` in `apps/docs` fails and names the page

### Requirement: Pages lead with the answer

Every authored page SHALL follow the page shape in `apps/docs/CONTRIBUTING.md`: one line on what the page
does, then the code, options in a table, the result and at most five "Good to know" items. Code SHALL be the
lines that matter, taken from a tested file by a named region.

#### Scenario: A page shows part of a tested file

- **WHEN** a page includes `<file>#<region>` and the file marks that region in one or more parts
- **THEN** `bun run generate` copies only those lines, and `bun run check` in `apps/docs` fails when the copy is stale

### Requirement: Generated documentation outputs are not edited by hand

Navigation (`meta.ts` files), the API and CLI reference, the error pages, the shared snippets,
`llms.txt`, `llms-full.txt`, the per-page Markdown and the docs bundled in the `relkit` package SHALL be
generated from catalogs, source JSDoc, the command model, the diagnostics catalog and authored pages.
Verification SHALL fail when a generated output is stale or obsolete.

#### Scenario: A generated file is stale

- **WHEN** a catalog or source changes and `bun run generate` has not been run
- **THEN** `bun run generate:check` in `apps/docs` fails

### Requirement: Documentation serves coding agents

The documentation SHALL serve coding agents through an `llms.txt` that links only Markdown pages, a Markdown
twin of every page, the docs of the installed version inside the `relkit` package, an `AGENTS.md` block in
created applications that points at those docs, and the `relkit` app skill. These surfaces SHALL come from the
same sources as the site and SHALL NOT name individual pages that a rename could stale.

#### Scenario: An agent works in a created app

- **WHEN** an agent opens a freshly created application
- **THEN** `AGENTS.md` points it at `node_modules/relkit/docs`, which matches the installed version

### Requirement: New pages are scaffolded

A new page SHALL be created with `bun run docs:new <type> <path>` in `apps/docs`, which writes the page from
its template and registers it in the navigation catalog, the page inventory and the installation coverage so
that `bun run check` passes.

#### Scenario: An author adds a page

- **WHEN** an author runs `bun run docs:new how-to docs/build/cache/purge-a-key`
- **THEN** the page, its catalog entry, inventory row and installation coverage entry exist and `bun run check` passes

### Requirement: Documentation changes are reviewed by tier

Prose-only edits SHALL need passing checks and one reviewer. Changes to navigation, `redirects.json`,
generators and checks under `apps/docs/scripts`, page templates and new pages SHALL need a maintainer,
requested through `.github/CODEOWNERS`. Every docs pull request SHALL carry the `docs-writer` agent's review
checklist.

#### Scenario: A pull request changes a redirect

- **WHEN** a pull request changes `apps/docs/redirects.json`
- **THEN** the code owner is requested as a reviewer

### Requirement: The relkit-docs skill stays current

A pull request that changes `WRITING.md`, `apps/docs/CONTRIBUTING.md`, a page template or the docs pipeline
SHALL update the `relkit-docs` skill in the same pull request. A test SHALL fail when the skill or the
`docs-writer` agent names a path or a `bun run` script that no longer exists.

#### Scenario: The skill names a removed script

- **WHEN** the skill names a `bun run` script that is not in `package.json`
- **THEN** `tests/unit/docs-skill.test.ts` fails and names the script
