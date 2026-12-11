---
"relkit": patch
---

Fixed: the `RELKIT_CREATE_UNTESTED` description says what CI tests before a release and what counts as tested. On Bun, CI creates every template with its examples, starts 20 newly created projects of it and restarts one 20 times; a template is tested when every start responded within 30 seconds. On Node 22 and 24, CI creates every template with npm and no Bun; a template is tested on that Node major version when its tests, `check`, `typecheck` and Node build passed, and its server answered the health check unless it needs a service. RelKit 1.0.0 tested only `minimal`, on Bun. You see the warning for a template the release did not test on your runtime, `--no-examples`, or a newer Bun minor version.
