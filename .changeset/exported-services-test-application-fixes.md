---
"relkit": patch
"@relkit/testing": patch
---

In `createTestApplication`, an event with no provider binding runs on the in-process provider, so a function that publishes it no longer fails with `RELKIT_EVENT_PROFILE_UNKNOWN`. A function with `timeoutMs` that uses a cache, bucket or event client no longer times out at once on the test clock, which starts at 0: clients now get the time the invocation has left on the wall clock.
