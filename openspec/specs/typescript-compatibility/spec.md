# typescript-compatibility Specification

## Purpose

Defines which TypeScript versions RelKit supports for applications and for its own codebase, and how
type guarantees reach developers without editor-specific tooling.

## Requirements

### Requirement: Type guarantees through plain tsc

Every type-level guarantee RelKit gives applications SHALL be enforced by running the project's own
`tsc` with generated declaration files, without an editor plugin.

#### Scenario: Plugin disabled

- **WHEN** the editor plugin is removed from a project's tsconfig
- **THEN** `tsc` still reports the same route and context type errors

### Requirement: TypeScript 7 applications

Applications SHALL be able to type-check with TypeScript 7 or 5.9, and `relkit check`, `relkit add`
and `relkit migrate` SHALL work with either.

#### Scenario: App on TypeScript 7

- **WHEN** a generated app's TypeScript dependency is TypeScript 7
- **THEN** `tsc`, `relkit check` and `relkit add function` succeed

### Requirement: Check uses the project's compiler

`relkit check` SHALL type-check by running the project's installed TypeScript compiler as a separate
process, and SHALL report its errors as RelKit diagnostics.

#### Scenario: Type error is reported

- **WHEN** a handler has a type error
- **THEN** `relkit check` reports it with file, line and the compiler's message

### Requirement: Optional editor plugin

The editor plugin SHALL be optional and SHALL only add conveniences such as quick fixes; removing it
SHALL NOT change any check result.

#### Scenario: Editor without plugin support

- **WHEN** an editor that cannot load TypeScript plugins opens a RelKit project
- **THEN** every RelKit type error still appears through the normal TypeScript language service

### Requirement: RelKit builds with TypeScript 7

The RelKit repository SHALL type-check and build with TypeScript 7. Features that parse source with
the TypeScript 5 JavaScript API SHALL use a private dependency that does not constrain the
application's TypeScript version.

#### Scenario: Repository CI on TypeScript 7

- **WHEN** CI type-checks the workspace
- **THEN** it runs TypeScript 7 and passes

### Requirement: TypeScript matrix

CI SHALL type-check generated applications with TypeScript 5.9 and with TypeScript 7.

#### Scenario: Regression on one version

- **WHEN** generated declarations fail only on TypeScript 7
- **THEN** the TypeScript 7 job fails before merge

### Requirement: Editor behaviour of the authoring APIs is verified

The repository SHALL keep assertions on what an editor suggests and reports in the authoring APIs, for each authoring surface, and SHALL run them with the type tests on TypeScript 5.9 through its language service and on TypeScript 7 through its language server.

#### Scenario: A typing change removes a suggestion

- **WHEN** a change makes the editor stop suggesting the entry names for `connection` on a feature
- **THEN** `bun run test:types` fails on both compilers

### Requirement: The editor plugin follows template names

The `@relkit/cli/editor` TypeScript plugin SHALL offer go-to-definition from the `template` string of
`defineEmail` and `definePdf`, and from a descriptor that names none, to the resolved template file. It SHALL
offer go-to-definition from the id in `TemplateProps<"<id>">` to the descriptor with that id. It SHALL offer
a quick fix for an unknown name that lists the registered templates of that kind.

#### Scenario: Go to the template

- **WHEN** a developer asks for the definition of `"order-receipt"` in `template: "order-receipt"`
- **THEN** the editor opens `src/templates/emails/order-receipt.tsx`

#### Scenario: Go to the descriptor

- **WHEN** a developer asks for the definition of `"orders.receipt"` in `TemplateProps<"orders.receipt">`
- **THEN** the editor opens `src/services/orders/emails/order-receipt.email.ts`

#### Scenario: A quick fix for a typo

- **WHEN** `template` holds `"order-reciept"` and `src/templates/emails/order-receipt.tsx` exists
- **THEN** the editor offers to replace it with `"order-receipt"`

### Requirement: Template name errors do not need the plugin

The type error for an unknown template name, and for an unknown id in `TemplateProps`, SHALL come from the
generated registry through plain `tsc`; removing the plugin SHALL NOT change any check result. Rename and
find-references SHALL NOT be promised across either string.

#### Scenario: Editor without plugin support

- **WHEN** an editor that cannot load TypeScript plugins opens the same file
- **THEN** the unknown name is still reported as a type error

#### Scenario: An unknown id without the plugin

- **WHEN** `tsc --noEmit` runs on a template that declares `TemplateProps<"orders.reciept">`
- **THEN** it reports one error on the id

### Requirement: Generated projects type-check JSX after the first email or PDF

A project that defines an email or a PDF SHALL type-check its templates with plain `tsc` under
`"jsx": "react-jsx"` and the project's strict settings, with `src/templates/**/*.tsx` in `include`, the
generated `template-checks.ts` in `files` and `@types/react` installed. The pattern SHALL cover
`src/templates` only: a `.tsx` file elsewhere under `src` SHALL NOT join the backend's type-check through
this change. A project that defines neither SHALL keep its `tsconfig.json` without a `jsx` option.

#### Scenario: The props check runs under `tsc`

- **WHEN** `tsc --noEmit` runs in a project whose template requires a prop the descriptor's input lacks
- **THEN** it reports the error in `template-checks.ts`, with no RelKit command involved

#### Scenario: A project with a template

- **WHEN** `tsc --noEmit` runs in a project with one email template
- **THEN** it passes, and a wrong prop in the template is reported

#### Scenario: A `.tsx` file outside the templates folder

- **WHEN** a project with one email has a `.tsx` file under `src` and outside `src/templates` that uses DOM
  types and that no backend file imports
- **THEN** the root `tsc --noEmit` does not read that file

#### Scenario: A fullstack project

- **WHEN** `bun run typecheck` runs in a project created from the `fullstack` template with one email and
  one PDF
- **THEN** the root type-check and the web type-check both pass

#### Scenario: A project without templates

- **WHEN** a project is created from any template and no email or PDF is added
- **THEN** its `tsconfig.json` has no `jsx` option and includes no `.tsx` pattern

### Requirement: The editor plugin follows names

The `@relkit/cli/editor` TypeScript plugin SHALL offer go-to-definition from a descriptor's name,
wherever a name is accepted, to the file that defines that descriptor.

#### Scenario: Go to a dependency

- **WHEN** a developer asks for the definition of `"orders.prices"` in `cache: ["orders.prices"]`
- **THEN** the editor opens `src/services/orders/cache/prices.cache.ts`

#### Scenario: Go to a route target

- **WHEN** a developer asks for the definition of `"orders.getOrder"` in a route map
- **THEN** the editor opens that function's file

### Requirement: The editor plugin renames names

The plugin SHALL offer a rename on a descriptor's name that makes the edits `relkit rename` makes, and
SHALL update references when a descriptor file is renamed in the editor. For a kind with a durable
identity it SHALL refuse the rename and name the command and its flag.

#### Scenario: Rename a function

- **WHEN** a developer renames `"orders.getOrder"` to `"orders.fetchOrder"` in one reference
- **THEN** the function's file or `id` and every other reference change with it

#### Scenario: A file is renamed

- **WHEN** `get-order.function.ts`, which has no `id`, is renamed to `fetch-order.function.ts` in the
  editor
- **THEN** every reference to `orders.getOrder` becomes `orders.fetchOrder`

#### Scenario: Rename a task

- **WHEN** a developer asks to rename a task's name
- **THEN** the editor refuses and says to use `relkit rename` with `--accept-identity-change`

### Requirement: Name errors do not need the plugin

A name that does not exist, or is of the wrong kind, SHALL be a type error from the project's compiler
with no plugin loaded. When the generated registry is older than a descriptor file, the plugin SHALL
show a note on the unknown name that says to run `relkit check` or `relkit dev`.

#### Scenario: Plain compiler

- **WHEN** `tsc` runs on a project with a misspelled name and no editor
- **THEN** it reports the error at the string

#### Scenario: A file added while nothing runs

- **WHEN** a descriptor file is added with no `relkit dev` running and its name is used
- **THEN** the editor's note on that name says the registry is out of date and names the two commands
