/**
 * Registers the TypeScript module hooks for one Node process. The CLI starts every Node child
 * that evaluates application sources with `--import` pointing here.
 * An error then names the line of the source file, not the line the hooks turned it into.
 */
import { register, setSourceMapsSupport } from "node:module";

// The maps of installed packages would only slow the start of every process.
setSourceMapsSupport(true, { nodeModules: false });

register(
  new URL(
    import.meta.url.endsWith(".ts") ? "./typescript-hooks.ts" : "./typescript-hooks.js",
    import.meta.url,
  ),
);
