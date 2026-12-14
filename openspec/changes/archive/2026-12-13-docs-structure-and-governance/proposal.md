# Describe the docs structure and its governance

## Why

The docs revamp changed how the documentation is organised, which outputs exist and who reviews changes. The
`developer-documentation` spec still describes the earlier layout and has no rule for page types, the generated
outputs agents read, or how a docs change is reviewed. Without it, nothing states what the docs checks protect.

## What Changes

- The spec names the content folders and the one Docs sidebar the owner accepted on 2026-12-10: Getting
  started, then The basics, Digging deeper, Develop and ship and More, with only Getting started open,
  integrations under their topic, one Testing group and one flat list of guides. The header links Docs,
  API reference, Blog and Changelog.
- Every authored page declares one page type from a fixed list and follows that type's template.
- The spec lists the generated outputs that are never edited by hand: navigation, API and CLI reference,
  error pages, shared snippets, `llms.txt`, per-page Markdown and the docs bundled in the `relkit` package.
- The spec states the agent surfaces: the Markdown indexes, the bundled docs, the `AGENTS.md` block in created
  apps and the app skill.
- The spec states the governance rules: `bun run docs:new` for new pages, two review tiers with code owners,
  and the `relkit-docs` skill kept current in the same pull request as the rules it describes.

No requirement is removed or changed; the new requirements are added beside the existing ones.

## Capabilities

### Modified Capabilities

- `developer-documentation`: adds the structure, page-type, generated-output, agent-surface and governance
  requirements.

## Impact

- Docs only. No package, template or runtime behavior changes.
- Evidence lives in the existing checks: `bun run check` and `bun run test` in `apps/docs`, and
  `tests/unit/docs-skill.test.ts`.
