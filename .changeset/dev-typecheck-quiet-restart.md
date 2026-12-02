---
"@relkit/cli": patch
---

`relkit dev` no longer restarts the type checker while the first saves after start reload. A file saved during the checker's first pass is checked by the running checker when it is saved again; only a file saved during that pass and not since starts the checker again, once no pass has run for two seconds. Since 0.10.0 the checker restarted up to twice right after start, which made the second save after start 20 to 30 percent slower on a 4-CPU machine.
