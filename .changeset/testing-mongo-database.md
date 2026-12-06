---
"@relkit/testing": minor
---

`createTestDatabase(service, { kind: "mongo" })` and a test application on a `mongo()` entry open a fresh, uniquely named database on the replica set of `MONGO_URL`, dropped after the test; without a reachable server the failure is `RELKIT_TEST_DATABASE_UNAVAILABLE`, naming `MONGO_URL` and the two commands.
