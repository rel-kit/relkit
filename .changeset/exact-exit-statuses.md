---
"@relkit/cli": minor
---

Breaking: some failures of `relkit` have a more exact exit status. `relkit db` and `relkit migrate` end with the status of the signal that stopped them: 143 for `SIGTERM` and 129 for `SIGHUP`, before 130. `relkit docker` exits 1 when it cannot read `relkit.config.ts`, before 0 with a `note` field in its JSON, which is gone. `relkit graph check --hash` with a value that is not a hash and `relkit inspector` with a wrong option exit 2, before 1. `relkit auth` exits 1 when the database fails, before 2. No code changes. See [exit statuses](https://relkit.dev/guides/upgrade/relkit-1-11#exit-statuses).
