---
"relkit": minor
"@relkit/cli": minor
---

Breaking: `relkit check` fails with `RELKIT_EVENT_FUNCTION_TARGET_INVALID` when a service lists an event-only function in `functions`. `relkit dev` and `relkit build` refused it before, as `RELKIT_INTERNAL_ERROR`. No code changes for an app that starts. See [an event-only function in a service](https://relkit.dev/guides/upgrade/relkit-1-11#event-functions).
