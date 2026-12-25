---
"@relkit/cli": patch
---

A page left open under `relkit dev` keeps its connections. They were dropped after 10 quiet seconds, so the page opened its channels and read its routes again about every 12 seconds.
