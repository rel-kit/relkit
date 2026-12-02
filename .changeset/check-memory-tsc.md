---
"@relkit/cli": minor
"relkit": patch
---

`relkit check` uses less memory. It no longer builds a TypeScript program of its own: the route-module and event-function checks are type probes that the project's `tsc` (TypeScript 5.9 or 7) evaluates in its own run, with the same `RELKIT_*` codes, positions and messages. The command runs as separate processes, one after another: the project is prepared, the compiler runs, and the result is published, so the memory of evaluation and of `tsc` no longer add up.

When `tsc` stops at an error in `tsconfig.json` or at a syntax error, RelKit's type diagnostics appear together with the type errors, once that error is fixed.
