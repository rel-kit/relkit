# Require Bun 1.4.1 and allow breaking changes in 1.x

## Why

Bun before 1.4.1 can stop a whole server when a client leaves early, and RelKit carries workarounds for
it. Requiring a newer Bun breaks applications on an older one, and the 1.0 policy lets that happen only in
2.0. The maintainer decided that 1.x is the line for experiments and that 2.0 is released once no large
breaking changes are expected.

## What Changes

- **BREAKING**: RelKit needs Bun 1.4.1 or later. Every package declares it, CI tests that version in place
  of 1.3.10, and the server refuses to start on an older Bun with `RELKIT_BUN_VERSION_UNSUPPORTED`.
- The workarounds that only an older Bun needs are removed.
- A breaking change of Core may ship in a 1.x minor release, never in a patch. It is marked Breaking and
  links an upgrade guide section. It needs a `relkit migrate` rule only when application code has to change.
- The deprecation window and the promise for the forms deprecated in 1.x stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `release-stability`: when a breaking change may ship, and when it needs a migration rule.
- `provider-authoring-kit`: when the provider contract may break.
- `runtime-portability`: the lowest supported Bun, and the refusal below it.

## Impact

`engines` of every package, the Bun runtime adapter, the development proxy, `relkit doctor`, the runtime CI
matrix, `scripts/breaking-migrations.ts`, the policy pages, and a new upgrade guide.
