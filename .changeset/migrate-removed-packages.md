---
"@relkit/cli": patch
---

Fixed: `relkit migrate` reports each import and dependency of a package removed after 0.9, `@relkit/drizzle`, `@relkit/local`, `@relkit/docker`, `@relkit/effect-mq`, `@relkit/aws`, `@relkit/pulumi` and `@relkit/cloudflare`, as a change to make by hand, with the replacement `relkit check` names. Before, it listed none of them, and the first sign was `relkit check` failing to load `relkit.config.ts`.
