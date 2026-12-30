---
"@relkit/cli": minor
---

Breaking: `relkit check` fails with `RELKIT_DUPLICATE_CONSTANT` when two files register the same constant name. Before, the check passed and the application did not start. No code changes for an app that starts. See [one constant name in two files](https://relkit.dev/guides/upgrade/relkit-1-11#duplicate-constants).
