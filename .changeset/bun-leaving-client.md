---
"relkit": patch
"@relkit/cli": patch
"@relkit/testing": patch
---

A client that leaves while its answer is being sent no longer stops the server. On Bun before 1.4.0, a connection that closed at that moment could end the whole process, with `relkit start` and with `relkit dev`. Bun 1.4.0 corrects the fault itself. Node servers were never affected.
