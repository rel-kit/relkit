---
"@relkit/client": patch
---

Fixed: `useChannel` returns `error`, the reason its `status` is `"error"`, and a REST stream that ends early throws `RELKIT_STREAM_FAILED` in place of looking complete. [`useChannel`](https://relkit.dev/docs/api/client#usechannel)
