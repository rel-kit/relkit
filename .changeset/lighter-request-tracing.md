---
"relkit": patch
---

Fixed: tracing a request uses less CPU, so a busy server keeps answering at a load that made requests time out before. Changes to one span at the same moment arrive as one `span.updated` event.
