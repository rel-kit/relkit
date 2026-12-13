# Evidence: add-emails-and-pdfs

## Phase 1 spike (2026-12-12)

Run on macOS arm64 (Apple silicon) in scratch projects outside the repository, with Bun 1.3.10, Node
22.23.2 and Node 24.22.2. The published `relkit`, `@relkit/cli` and `create-relkit` 1.0.0 stood in for the
workspace. Provider and library facts read from documentation are in
[`provider-research.md`](provider-research.md), each with its link.

### Library versions

| Package               | Version                                        | Notes                                                                                                                                                                 |
| --------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `react-email`         | 6.11.20                                        | Peers: `react` and `react-dom` `^18.0 \|\| ^19.0 \|\| ^19.0.0-rc`. Depends on `@react-email/render` `>=2.3.2` (2.3.2 resolved).                                       |
| `@react-email/render` | 2.3.2                                          | Peers: `react` and `react-dom`. Exports `render`, `toPlainText`, `pretty`. Imports `react-dom/server` at run time.                                                    |
| `takumi-pdf`          | 0.22.2 (published 2026-12-12)                  | Peer: `react` `^18.0.0 \|\| ^19.0.0`. Depends on `@takumi-rs/helpers` 2.23.2. Licence MIT or Apache-2.0. The design read 0.18.2; four more minors have shipped since. |
| `react`, `react-dom`  | 19.3.1 (scratch), 19.2.8 (fullstack template)  | Both accepted by both engines.                                                                                                                                        |
| `@types/react`        | 19.3.3 (scratch), 19.2.18 (fullstack template) |                                                                                                                                                                       |
| `typescript`          | 5.9.3 (generated projects), 7.0.2 (workspace)  |                                                                                                                                                                       |

`react-dom` is required: `react-email` declares it as a peer and `@react-email/render` loads
`react-dom/server`. Task 4.1 adds it as an optional peer of `relkit`.

`react-email` 6 is one package carrying the components, the renderer and the preview CLI. Installing it
brings about 100 packages (`esbuild`, `tailwindcss`, `socket.io`, `chokidar`, `prismjs`, `marked`,
`css-tree` among them), and importing its root loads `tailwindcss`, `prismjs`, `marked` and `css-tree`.

### 1.1 Renders on Bun, Node 22 and Node 24

One React Email template (`Html`, `Head`, `Preview`, `Tailwind`, `Body`, `Container`, `Heading`, `Text`,
`Button`) and one Takumi document (60 lines, `tw` prop, A4, a `footer` with `PageNumber` and `TotalPages`,
Inter 400 and 700 passed through `fonts`). The PDF was opened with pdf.js.

| Runtime      | Email                               | Text part                           | PDF                                                                                    |
| ------------ | ----------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------- |
| Bun 1.3.10   | 2938 bytes, starts with `<!DOCTYPE` | `toPlainText` gives "THANKS, ADA …" | 14296 bytes, `%PDF-1.7`, 3 pages, 595 × 842 pt, footers "Page 1 of 3" to "Page 3 of 3" |
| Node 22.23.2 | same bytes                          | same                                | same bytes                                                                             |
| Node 24.22.2 | same bytes                          | same                                | same bytes                                                                             |

Warm timings in that run: email 60 to 85 ms, PDF 93 to 108 ms. Node ran the output of `tsc` (TypeScript 5.9.3,
`"jsx": "react-jsx"`).

Finding: in a footer with `display: flex`, as the design's example writes it, the spaces around the
counters collapse, and pdf.js reads "Page1of3". A footer that wraps the text in one element keeps them.
The design's example (D14) needs that change.

### 1.2 Inside `relkit dev`, `relkit build` and the image

A project created with `create-relkit@1.0.0 --template api`, with the two templates inside a service (the
`src/templates` root does not exist before task 3.6, and `relkit check` reports `RELKIT_DOMAIN_BOUNDARY` for
it today) and a function that renders both.

| Where                                            | Result                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `relkit dev` on Bun                              | Passes. Email 2938 bytes; PDF 3 pages, A4, "Page 1 of 3" to "Page 3 of 3". A font read with `new URL(…, import.meta.url)` from the source tree loads.                                                                                                                                                                  |
| `relkit build` on Bun (`bun build --target=bun`) | **Fails**: `RELKIT_BUILD_FAILED: error: cannot write multiple output files without an output directory`. Takumi's `bun` entry imports the `.wasm` file, `bun build` emits it as a second file, and `relkit build` passes `--outfile`.                                                                                  |
| `relkit build --runtime node` on Node (esbuild)  | Builds, then **the server exits at start**: `ENOENT … .relkit/build/pkg/takumi_pdf_wasm_bg.wasm`. Takumi's `node` entry reads the WASM with `new URL("../pkg/…", import.meta.url)`, which no longer points at the package once bundled. The import runs at module load, so the whole server fails, not only the route. |
| `relkit docker` image                            | Not built. The image runs the output of `relkit build`, which fails on Bun and does not start on Node, so no render can happen in it. The owner moved the image check to task 6.9 on 2026-12-12.                                                                                                                       |

The same failures were reproduced outside RelKit with the bundler options `relkit build` uses: `bun build
--target=bun` fails to write, `bun build --target=node` and esbuild (`platform: "node"`, no conditions)
fail with `ENOENT` at start, and esbuild with the `bun` condition fails with `No loader is configured for
".wasm" files`. React Email bundles and renders in every case.

Two fixes were tried, and each loads the WASM and renders the same bytes in the three combinations
`relkit build` produces (`bun build --target=bun` on Bun, `bun build --target=node` on Node, esbuild on Node):

1. Keep `takumi-pdf` external, as `relkit build` already keeps the HTTP transport packages and
   `@relkit/langchain`, and install it in the build's production `package.json` (today `dependencies` is
   empty). The package then reads its WASM from `node_modules`.
2. Import `takumi-pdf/no-init`, which exports `initSync`, and have RelKit read the WASM bytes from a file
   that `relkit build` copies beside `index.js`.

Neither was in the design. The owner chose fix 1 on 2026-12-12 (design D17, task 6.9).

### 1.3 The `tw` prop under strict settings

Under the generated project's settings (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`verbatimModuleSyntax`, `isolatedModules`, `skipLibCheck`, `lib: ["ES2022"]`, `types: ["bun"]`) plus
`"jsx": "react-jsx"`:

- A template that uses `tw` and imports nothing from Takumi fails: `Property 'tw' does not exist on type
'DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>'`.
- The prop type-checks as soon as `takumi-pdf/primitives` is in the program: its declaration file augments
  `react`'s `DOMAttributes` with `tw?: string`. A value import, a type-only import
  (`import type {} from "takumi-pdf/primitives"`) and a re-export through a stand-in for `relkit/pdfs` all
  work.

So no separate augmentation file is needed: `relkit/pdfs` re-exports `PageNumber` and `TotalPages` from
`takumi-pdf/primitives`, and its declaration file brings the augmentation with it. The augmentation is
global, so once any template imports `relkit/pdfs`, `tw` is accepted on every element of that program,
email templates and, in a fullstack project, web pages included. `skipLibCheck: false` reports errors
inside both engines' declaration files (`RequestInfo`, `WebAssembly`, `HTMLTableCellElement` and untyped
`css-tree`, `prismjs`, `html-to-text`); generated projects set it to `true`.

### 1.4 The registry of D10 by hand

A stand-in `relkit/emails` with `defineEmail`, `TemplateProps` and `TemplateFor`; a descriptor with a zod 4
input and `template: "order-receipt"`; a hand-written `context-registry.d.ts` with `Relkit.EmailTemplates`
and `Relkit.Emails` mapping `"orders.receipt"` through `typeof import("…").default`; a template that declares
`TemplateProps<"orders.receipt">` and imports nothing from the service; and a `template-checks.ts` with one
`satisfies TemplateFor<"orders.receipt">`.

| Case                                                    | `tsc --noEmit` (5.9.3)                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| As written                                              | No error; no circular type.                                                                                                          |
| Template reads a prop the input lacks                   | One error on the template: `Property 'orderNumber' does not exist on type '{ name: string; orderId: string; totalCents: number; }'`. |
| Template requires a field the input lacks               | One error in `template-checks.ts`, naming `coupon`.                                                                                  |
| Template name typo in the descriptor                    | One error on `template`.                                                                                                             |
| Id the registry lacks, first version of `TemplateProps` | Five errors: one on the id, then one per prop the template reads (the props become `never`) and one in `template-checks.ts`.         |
| Same, with `TemplateProps` guarded                      | One error, on the id: `Type '"orders.reciept"' does not satisfy the constraint '"orders.receipt"'`.                                  |

The guard that gives one error: `[Id] extends [keyof Relkit.Emails] ? InputOf<Relkit.Emails[Id]> : any`.
Task 2.1 writes `TemplateProps` that way.

### 1.5 A pdfcn block

The pdfcn repository is `shadcn-labs/pdfcn`, MIT
([LICENSE](https://github.com/shadcn-labs/pdfcn/blob/main/LICENSE)). The registry at
`https://www.pdfcn.dev/r/registry.json` lists 101 items, 46 of them for Takumi.

- **What the blocks import.** `@pdfcn/takumi/invoice-minimal` is not written with HTML elements and `tw`.
  It uses pdfcn's own react-pdf-style primitives (`Document`, `Page`, `View`, `Text`, `StyleSheet`) from a
  copied file, `lib/pdf-primitives.tsx`, which imports only `react` and draws `div`s with inline styles
  converted from points to pixels. No block file imports `takumi-pdf`. The theme comes from
  `PdfcnThemeProvider`, which writes a module-level variable during the render instead of using React
  context. So "import primitives from `relkit/pdfs`" does not apply: a block needs pdfcn's own primitives
  file, not the engine's.
- **What the registry writes and where.** `shadcn add @pdfcn/takumi/invoice-minimal` wrote 18 files:
  `src/components/pdf/**`, `src/lib/pdf-primitives.tsx`, `src/lib/pdf-svg.tsx`, `src/lib/resolve-color.ts`,
  `src/lib/pdf-themes/*`, `src/types/pdf-*.ts`. It kept the registry's target paths whatever the
  `components.json` aliases said, rewrote `@/` to the project's `@app/`, and added `@takumi-rs/helpers` to
  `package.json` (no copied file imports it). In a RelKit project those folders would sit beside
  `src/services`, and in the flat layout `src/lib` and `src/components` would read as services. So `relkit
add pdf-block` cannot run the shadcn CLI as is: it has to fetch the registry items itself (the item and its
  `registryDependencies`, which are plain JSON) and write every file under `src/templates/pdfs/blocks/`,
  rewriting the imports.
- **A fixed revision.** The site serves only the latest. The built registry JSON is committed under
  `apps/web/public/r/` in the repository, and
  `https://raw.githubusercontent.com/shadcn-labs/pdfcn/<commit>/apps/web/public/r/{name}.json` serves any
  commit; a `components.json` `registries` entry with that URL made `shadcn add` resolve the block and its
  dependencies at commit `0a169c96667b1dadb9f951f308b6cd9bd0d96e84`. The repository has no tags or
  releases, so the revision is a commit SHA.
- **Version skew.** pdfcn's lockfile resolves `takumi-pdf` 0.11.0 (its range is `^0.11.0`). The block
  rendered on 0.22.2 (2 pages, A4) and type-checked with no error under the strict settings above, but
  pdfcn builds and tests its blocks against a version eleven minors older than the current one.

### 1.6 and 1.10 Libraries and providers

See [`provider-research.md`](provider-research.md): sections A1 to A7 for the seven providers, B1 to B6
for the libraries, and "Differences from design.md" for 28 corrections. D24 was corrected from it. The
points no page settles are listed there under "Points the spike could not close".

From running Takumi 0.22.2, beside the research:

- `render()` options: `size` (`a3`, `a4`, `a5`, `b4`, `b5`, `jis-b4`, `jis-b5`, `ledger`, `legal`,
  `letter`, or dimensions), `landscape`, `margin`, `header`, `footer`, `pages` (first, last, odd and even
  overrides of the bands), `pageRanges`, or `viewport` for single-page output, and `fonts`, `fontFamilies`,
  `images`, `css`, `lang`, `metadata`, `outline`, `backgroundColor`, `uncoveredText`, the conformance
  options (`pdfa`, `tagged`, `attachments`) and `signal`.
- `takumi-pdf/no-init` exports `initSync` and `init`, so the caller can load the WASM bytes itself (1.2).

### 1.11 Typing by capability

Built against the published `relkit` 1.0.0 types: two adapter factories made with `defineProviderAdapter`
and `defineProviderBehavior`, `resend()` with every capability and `ses()` with none and a type-only
`Extras` marker (`{ configurationSet?: string }`); `defineApp({ env, providers: { email: resend(),
transactional: ses() } })`; the selection rule in types; and a client type per entry.

- **A Core type has to change.** `ApplicationDescriptor` keeps the entries only as names
  (`"~connections"?: ConnectionNamesOf<Entries>`), so the adapters' `behavior` literals cannot be read from
  `typeof app`. With one added type-only member, `readonly "~entries"?: Entries`, beside `"~connections"`,
  everything below works. Without it every client type is `never`. It is an optional, type-only addition to
  an exported Core type in `packages/relkit/src/app/define-app.types.ts`; no provider protocol type changes.
  The proposal's statement that no Core API changes before phase 2 has to be corrected.
- With that member, `use.ts` compiles: `resend()` takes `scheduledAt` and `idempotencyKey` and has
  `cancel` and `get`; `ses()` takes `provider: { configurationSet }`; two entries and no name select
  nothing (`never`).
- **The messages.** Each missing operation or option is one error, on its name. The form decides what `tsc`
  prints:

| Form                                                                     | Missing operation (`viaSes.cancel("id")`)                                                                         | Missing option (`scheduledAt: new Date()`)                                                              |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Generic alias of an object with the sentence as its key                  | `Type 'Unsupported<"transactional", "ses", "cancel">' has no call signatures.` (the alias name, not the sentence) | `Property '"providers.transactional (ses) does not support scheduledAt"' is missing in type 'Date' …`   |
| Template-literal string type                                             | `Type 'String' has no call signatures.` (unreadable)                                                              | `Type 'Date' is not assignable to type '"providers.transactional (ses) does not support scheduledAt"'.` |
| Object written inline at the member, string literal for options (chosen) | `Type '{ readonly "providers.transactional (ses) does not support cancel": never; }' has no call signatures.`     | `Type 'Date' is not assignable to type '"providers.transactional (ses) does not support scheduledAt"'.` |

The chosen form also gives `Type '"k"' is not assignable to type '"providers.transactional (ses) does not
  support idempotencyKey"'` and, for `provider` on an adapter with no extras, `… '"providers.email (resend)
  does not support provider options"'`. TypeScript 7.0.2 prints the same four lines. Each names the entry,
the adapter and the capability, so the member stays on the client typed as a message (D21), written
inline and not through a generic alias.

- At run time, relkit 1.0.0's `defineApp` refuses the entry: `providers.email is a email connection; email
connections go in providers.` Task 2.3 adds `email` to the capability table.

### 1.12 Fonts and images

| Case                                                             | Takumi 0.22.2                                                                                                                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No `fonts`                                                       | Renders. The WASM carries Geist (Latin, variable weight; OFL 1.1 per Takumi's `takumi-cli/assets/Geist-OFL.txt`), and the PDF embeds `Geist-Regular`. Not stated in the README, which says only that Takumi reads no system font. |
| `font-bold` or `font-mono` with no fonts                         | Renders with Geist.                                                                                                                                                                                                               |
| Greek or Cyrillic with no fonts, or a CJK glyph with Inter Latin | **Fails** (the default `uncoveredText: "error"`): `No font the text can use draws 日 (U+65E5), 本 (U+672C). Check each font's unicodeRange and the font-family stack, or register a font that draws them.`                        |
| Same with `uncoveredText: "placeholder"`                         | Renders glyph 0. `"blank"` draws nothing.                                                                                                                                                                                         |
| `fontFamily: "Roboto"` not registered                            | Renders with a registered font and reports nothing.                                                                                                                                                                               |
| `tw="font-[Inter]"`                                              | Uses the registered family.                                                                                                                                                                                                       |
| Image passed through `images: [{ src, data }]`                   | Drawn.                                                                                                                                                                                                                            |
| Image as a `data:` URL                                           | Drawn.                                                                                                                                                                                                                            |
| Image with a file path or a remote URL, no bytes passed          | **Dropped silently**: no fetch, no error.                                                                                                                                                                                         |

Fonts in builds: under `relkit dev` a font read with `new URL(…, import.meta.url)` loads; after bundling
that URL points at `.relkit/build/server/`, so fonts need the same treatment as the WASM (copied by `relkit
build`, or read from a path RelKit resolves). Not run in a build or image yet, since the build fails (1.2).

Options for the owner (D25):

- Default font: rely on Takumi's built-in Geist (no file to ship, Latin only, undocumented, changes with the
  pin), or ship one file with RelKit and always pass it (Inter or Geist, OFL 1.1, about 24 KB per Latin
  weight as WOFF2).
- An application's fonts: files under `src/templates/pdfs/fonts/`, named by family in the template
  (`fontFamily` or `tw="font-[Name]"`), passed through `fonts` by RelKit, and copied by `relkit build`.
- A family a template names that no font provides falls back without a word; RelKit can warn or fail.
- An uncovered glyph fails the render today, which RelKit maps to a coded error.
- Images: a file of the project read to bytes by RelKit, or bytes or a `data:` URL in the input; a remote
  address is dropped unless RelKit fetches it.

### 1.13 A fullstack project

Created with `create-relkit@1.0.0 --template fullstack`: `react` 19.2.8, `react-dom` 19.2.8,
`@types/react` 19.2.18, `typescript` 5.9.3, `next` 16.4.5. `bun add react-email@6.11.20 takumi-pdf@0.22.2`
left `react`, `react-dom` and `@types/react` unchanged. One email and one PDF template under
`src/templates`, the three edits of D16 (`"jsx": "react-jsx"`, `src/templates/**/*.tsx` in `include`,
`.relkit/generated/template-checks.ts` in `files`), and a hand-written `template-checks.ts`.

- `web/tsconfig.json` inherits `files` from the root file. `tsc -p web/tsconfig.json --showConfig` lists
  `../.relkit/generated/route-module-checks.ts`, `../.relkit/generated/context-registry.d.ts` and
  `../.relkit/generated/template-checks.ts`, so the web type-check reads both templates, with `"jsx":
"preserve"` and the DOM library.
- `bun run typecheck` (`tsc --noEmit && tsc --noEmit -p web/tsconfig.json`) passes. No `files` edit for the
  web configuration is needed, and 7.3 gets none.
- Both engines accept the template's `react` 19.2.8.

### 1.7 Versions to pin

Confirmed by the owner on 2026-12-12:

- `takumi-pdf`: exactly `0.22.2`, the version every check of this phase passed on (bundled only through one
  of the two fixes of 1.2).
- `react-email`: `^6.11.20`, the version run here; it accepts `react` 18 and 19.

The pdfcn blocks' own pin (0.11.0) is far from 0.22.2. The block of 1.5 works on 0.22.2, but the recorded
pdfcn revision would need its blocks checked against the pin in each release that moves either.

### Results that differ from the design (for 1.8 and 1.9)

1. `relkit build` cannot bundle `takumi-pdf` on either runtime (1.2). A check of 1.2 fails, so 1.9 applies.
   Fix: keep it external and install it in the build, or load the WASM through `takumi-pdf/no-init` from a
   file the build copies.
2. Typing by capability needs a type-only member on `ApplicationDescriptor` (1.11); the proposal says no
   Core API changes.
3. pdfcn blocks are not HTML and `tw`: they bring their own primitives and a module-level theme, and their
   registry writes outside `src/templates`, so `relkit add pdf-block` writes the files itself (1.5).
4. pdfcn tracks `takumi-pdf` 0.11.0; the pin proposed is 0.22.2 (1.5, 1.7).
5. Takumi already ships Geist as a default font; an uncovered glyph fails the render; file and remote images
   are dropped silently (1.12).
6. `TemplateProps` needs a guard to report an unknown id as one error (1.4).
7. The footer of D14 loses its spaces under `display: flex` (1.1).
8. `react-email` 6 needs `react-dom` and is a heavy install (1.1).
9. The provider facts of D24, corrected from `provider-research.md` (1.10).

## 5.4: one send to the SES mailbox simulator (2026-12-12)

Approved by the owner on 2026-12-12. One email went out through `createSesProvider` of `@relkit/ses`,
with the adapter's own Signature Version 4 signing and no AWS SDK, from an SES account in the sandbox
(production access off, 200 emails a day, one a second) in `us-east-1`, sent from a verified domain
identity to `success@simulator.amazonses.com`.

The message carried a reply address, a custom header, a tag, a text attachment and a subject outside 7-bit
ASCII (sent as an RFC 2047 word). SES API v2 accepted it with HTTP 200 in 797 ms and returned the message
id `010001a26a579e20-2c75c494-9693-4fe3-88ee-575bdc5ee8c0-000000`. Credentials were passed as the three
`SES_*` variables, read from the local AWS profile for this one run; the adapter read no credential chain.

## 5.1, 5.7, 5.8: starter pack-and-smoke and docs (2026-12-12)

- `bun scripts/pack-and-smoke-email-provider-starter.ts` passes: the starter, copied outside the
  repository with the packed `relkit` and `@relkit/testing`, installs, runs the email conformance
  suite, typechecks and packs; the packed adapter is installed in a generated `api` app, which
  passes `relkit check`, its typecheck and `relkit build`, and the built server started with
  `NODE_ENV=production` sends through it (`starter_1`).
- `bun run test:docs` passes (43 of 43 tasks).
- The smoke found two defects, fixed in this change:
  - `relkit build` bundled templates with `--minify` only, which compiles JSX to `jsxDEV`; under
    `NODE_ENV=production` React's dev runtime exports no `jsxDEV`, so every send failed with a 500. The production bundle now uses `--production`. `packages/cli/tests/dev-send-emails.test.ts`
    runs the built server in production and failed before the fix.
  - `ensureEmailEngine` reported any load failure of `react`, `react-dom` or `react-email` as
    "not installed". It now rethrows the package's own error and reports only unresolved packages
    as missing (`packages/relkit/tests/emails/engine-broken.test.ts`).
- Bun 1.3.10 cannot import `react-dom/server` from react-dom 19.3.1 under `NODE_ENV=production`
  ("Expected CommonJS module to have a function wrapper"); 19.2.x loads. The smoke pins React
  19.2.4 until Bun fixes it; RelKit now surfaces that error instead of "not installed".

## 9.7: one project from a packed build (2026-12-12)

The checkout was packed with `preparePackedFixture` (`scripts/dev-readiness/packed-fixture.ts`),
`api` template, with `@relkit/resend` and `@relkit/inspector`, and served from its local registry.
In the created project, from the installed CLI:

- `relkit add email welcome --service hello --provider resend`, `relkit add pdf invoice --service hello`
  and `relkit add inspector` passed, then `relkit check` (only `RELKIT_EMAIL_LOCAL_OUTBOX` as
  information) and the typecheck.
- A `sendWelcome` function renders `context.pdfs.invoice` and sends `context.emails.welcome` with the
  PDF in `attachments`, behind `POST /welcome`; a `renderCheck` function renders both without sending,
  behind `GET /render-check`.
- `relkit dev` (`PORT=3400`): `POST /welcome` returned `outbox_…`; `.relkit/state/emails/outbox.json`
  holds `hello.welcome`, status `sent`, subject `Hello, Ada`, one attachment `welcome-pack.pdf`,
  `application/pdf`, 8370 bytes, starting `%PDF-`.
- `relkit inspector --port 3215`: the Emails page renders `hello.welcome` (`Hello, Ada`, 1.2 KB of
  HTML) and its Outbox tab lists the send; the PDFs page renders `hello.invoice` (one A4 page, 7.9 KB).
- `relkit build`, then `relkit start` with `PORT=3400` and a dummy `RESEND_API_KEY`:
  `GET /render-check` returned subject `Hello, Ada`, 1180 bytes of HTML, `welcome-pack.pdf`, `%PDF-`,
  8370 bytes. `/_relkit/v1/emails`, `/pdfs` and `/functions` answer 404 on the public port.

The run found two defects, fixed in this change:

- The Inspector's Emails and PDFs pages said "The emails API is unavailable": `requiresDeferredTransport`
  (`packages/relkit/src/runtime-hono/prepared-app.ts`) loads the inspection transport only for listed
  collections, and `emails` and `pdfs` were missing, so the requests reached the application's 404.
  The development front's block (`packages/cli/src/supervisor/proxy-inspection.ts`) gained the same two.
  `packages/relkit/tests/runtime-hono/prepared-app.test.ts` covers both paths.
- The PDF preview failed with `RELKIT_INSPECTOR_ACTION_FAILED`: graph responses redact content-named
  keys such as `body`, so the scaffolded PDF's `body` field vanished from the form and its input failed
  validation. `relkit add pdf` now scaffolds `text`. The project above was edited the same way by hand,
  since it was packed before the rename. Any email or PDF whose input has a field named `body`,
  `content`, `result` or another redacted key still loses it in the Inspector; that is left open.
