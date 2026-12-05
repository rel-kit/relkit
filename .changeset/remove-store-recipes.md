---
"@relkit/redis": minor
"@relkit/s3": minor
---

Breaking: the Docker recipes are removed with `docker()`: the `@relkit/redis/local-recipe` and `@relkit/s3/local-recipe` exports and `redisLocalRecipe` are gone, and `redis()` and `s3()` no longer carry a `localRecipe`. `relkit docker` writes the development services into `compose.yaml` instead. Before: `import { localRecipe } from "@relkit/redis/local-recipe"` After: `(removed; run relkit docker, then docker compose up -d)`.
