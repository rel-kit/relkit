---
"relkit": minor
"@relkit/cli": minor
"create-relkit": minor
"@relkit/inspector": minor
---

New: every command prints an error in one form. A terminal shows what did not happen, then `Cause`, `Where`, `Found`, `Expected`, `Fix` and `Docs` on their own lines, wrapped at its width, and what the command left behind. Redirected output keeps `CODE: message`, `next:` and `docs:`, and `--json` adds `fix`, `docs`, `where`, `causes` and more beside `code` and `message`. Passwords and tokens in a cause are masked. [Read an error](https://relkit.dev/docs/operate/cli#read-an-error)
