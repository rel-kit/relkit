---
"@relkit/cli": patch
"relkit": patch
---

`relkit start` now gives its server the server's own drain timeout to stop. Before, it killed the server one second after SIGTERM or Ctrl+C, so a running task or email could be cut. The limit is `RELKIT_DRAIN_TIMEOUT_MS` (60 seconds by default) and 10 seconds more. A server with nothing to finish still stops at once.
