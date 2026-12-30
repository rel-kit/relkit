---
"relkit": patch
"@relkit/cli": patch
"create-relkit": patch
---

Fixed: `relkit` names what went wrong in place of `RELKIT_INTERNAL_ERROR` or a general message: a busy or refused port, a full disk, a file it may not read, a database that refuses the connection, an application that throws or exits while it starts, a build from another release, and a missing runtime. `relkit dev` and `relkit start` print the error of the application with its file and line, and `relkit build` prints each bundler error with its place. A run that stopped half way says what stayed and how to undo it.
