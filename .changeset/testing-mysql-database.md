---
"@relkit/testing": minor
"relkit": patch
---

A `mysql()` entry gets a test database: `createTestDatabase(service, { kind: "mysql" })` and the test application create a fresh `relkit_test_…` database on the server of `MYSQL_URL` and drop it on close, so the developer's database is untouched and two runs at once do not collide. Without a reachable server the test fails with `RELKIT_TEST_DATABASE_UNAVAILABLE`, which names `MYSQL_URL`, `relkit docker` and `docker compose up -d --wait`.
