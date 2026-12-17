# my-app

A RelKit package that exports the `hello` service. Other RelKit applications install the
package and import the service from it.

Exported services are Labs: they can change in any release.

## Commands

```sh
bun install
bun run dev
bun run test
bun run check
bun run typecheck
bun run build
```

`bun run dev` runs the package's own project with the `dev` values from `export.ts`. Open
`GET /hello/greet?name=RelKit` to call the service. The project and its route are for development
and tests only: importers get neither, and never get the `dev` values.

`bun run build` writes the library and its contract to `dist/`. `relkit` is a peer dependency:
the importing application supplies it.

## Files

The service lives in `src/services/hello/`:

- `service.ts` declares the service.
- `functions/greet.function.ts` reads the props and calls the hook.
- `props.ts` declares the values an importer supplies.
- `hooks/format-name.hook.ts` declares a hook the importer can write.
- `export.ts` exports the service with its props, hook and `dev` values.

`src/routes/hello/greet/route.ts` serves the route. `src/index.ts` re-exports each exported service,
one line per service. Add another with `bun run relkit add service <name> --export`.

## Next steps

- [Export a service](https://relkit.dev/docs/build/services/export) covers props, hooks, `dev`
  values and the rules `relkit check` applies.
