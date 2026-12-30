---
"@relkit/cli": minor
---

Breaking: some failures of `relkit` moved to a code of their own: a `relkit jobs trigger` that cannot connect to the server, a registry that answers 401 or 403, a broken service contract, a failed `relkit rename` or `relkit migrate`, a database failure in `relkit auth`, a `relkit mcp` session that cannot be used, and files that cannot be read. No code changes: a script that compares codes takes the new ones from the table. See [error codes](https://relkit.dev/guides/upgrade/relkit-1-11#error-codes).
