# my-app

A RelKit TypeScript/Bun project with a bounded native LangChain agent and a
native LangGraph review workflow. The template uses LangChain's deterministic
model, so it runs without an API key, and keeps channels and agent threads in
Redis. Replace the model when connecting a production provider.

`compose.yaml` runs that Redis in Docker, and `.env.local` holds its `REDIS_URL`.
Start it before `relkit dev`; the tests use fakes and need no service.

## Commands

```sh
bun install
docker compose up -d
bun run dev
bun run test
bun run check
bun run typecheck
bun run build
```

The example route is `GET /hello?name=RelKit`. The assistant exposes typed todo
state and both native and function-derived tools. The review graph demonstrates
a typed interrupt and resume on an application-owned `threadId`.

Hello's boundary, functions, tools and agents live in `src/services/hello/`.
Routes stay in `src/routes/`, and Platform owns shared configuration. Public
descriptors use ordinary TypeScript and the native model APIs. After skipped
installation, install dependencies and run `bunx --no-install relkit dev --prepare`.
Existing flat additions preserve their root; `relkit migrate layout` previews a move.

## Next steps

- [Create and run an API](https://relkit.dev/docs/learn/create-an-app) starts the Orders tutorial.
- [Define an agent](https://relkit.dev/docs/build/agents/agents) covers this project's main capability.
