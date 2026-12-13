## ADDED Requirements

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
