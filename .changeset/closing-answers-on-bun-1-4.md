---
"relkit": patch
"@relkit/testing": patch
---

Fixed: on Bun 1.4.0 and later, before 1.5.0, an answer that closes the connection during an upload could be lost, and the client saw a dropped connection. Examples are 413 over the body limit, 503 when not ready and 400 for a malformed `Host` header. RelKit now reads and drops the rest of the upload first, for at most 500 ms and 16 MiB, then answers, so a client that has gone silent delays its answer by 500 ms at most. An upload that needs more than that can still be reset. The test listener of `@relkit/testing` does the same.
