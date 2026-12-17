---
"relkit": minor
"@relkit/cli": minor
---

Labs: an exported service's own middleware is part of the export, and an app mounts it by name in `src/routes/middleware/`, such as `defineMiddleware("/payments/*", "payments.verifySignature")`. It runs with the import's names, variables and props; each mount is its own middleware, and middleware no file mounts never runs. An import is served over HTTP only by the app's route files that name its functions, such as `defineRoutes({ POST: "payments.status" })`; they are ordinary routes, listed in OpenAPI. `importService` has no `basePath`, `mount` or `middleware` option. `relkit build` records owned middleware in the built export, and startup adds the variables an import's middleware reads. `relkit env` (`list`, `check`, `example`) shows an import's variables beside the app's, under the name the importer reads each by; a `service.ts` it cannot load stops it with an error that names the file. [Import a service](https://relkit.dev/docs/build/services/import#middleware)
