---
"relkit": patch
---

Fixed: the `RELKIT_CREATE_UNTESTED` description says what CI tests before a release and what counts as tested. CI creates every template with its examples on Bun, starts 20 newly created projects of it and restarts one 20 times; a template is tested when every start responded within 30 seconds. RelKit 1.0.0 tested only `minimal`. You see the warning for a template the release did not test, `--no-examples`, creating on Node, or a newer Bun minor version.
