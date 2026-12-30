---
"@relkit/cli": minor
---

Breaking: some failures of `relkit` moved to a code of their own: a `relkit jobs trigger` that cannot connect to the server, a registry that answers 401 or 403, a broken service contract, a failed `relkit rename` or `relkit migrate`, a database failure in `relkit auth`, a `relkit mcp` session that cannot be used, a `relkit jobs` input file or manifest that is not valid, and a file, port or connection a command cannot use. No code changes: a script that compares codes takes the new ones from the table. See [error codes](https://relkit.dev/guides/upgrade/relkit-1-11#error-codes).
