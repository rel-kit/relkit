# Tasks

> One pull request, docs revamp task P5-05. Check a box only after its verification passed.

## 1. Spec

- [x] 1.1 Add the delta requirements in `specs/developer-documentation/spec.md`; verify `openspec validate docs-structure-and-governance --strict`.

## 2. Governance tooling

- [x] 2.1 Add `bun run docs:new <type> <path>` in `apps/docs`; verify `bun test tests/new-page.test.ts` in `apps/docs`.
- [x] 2.2 Add review tiers, the skill-upkeep rule and the review-mode steps to `apps/docs/CONTRIBUTING.md`, the `relkit-docs` skill and the `docs-writer` agent, and the docs entries to `.github/CODEOWNERS`; verify `bun test tests/unit/docs-skill.test.ts`.
