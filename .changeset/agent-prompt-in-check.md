---
"relkit": minor
"@relkit/cli": minor
---

Breaking: `relkit check` and `relkit add` fail with `RELKIT_AGENT_PROMPT_INVALID` when an agent's prompt has no `id` and no export. Before, they passed, and `relkit build` and `relkit dev` failed. No code changes for an app that starts. See [an agent's prompt without an ID](https://relkit.dev/guides/upgrade/relkit-1-11#agent-prompts).
