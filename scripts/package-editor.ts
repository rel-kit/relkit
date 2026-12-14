import { resolve } from "node:path";

/** tsserver requires a CommonJS plugin factory, even when the CLI uses ESM. */
const holder = resolve(import.meta.dir, "../packages/cli/src/editor-typescript.ts");
const result = await Bun.build({
  entrypoints: [resolve(import.meta.dir, "../packages/cli/src/editor.ts")],
  target: "node",
  format: "cjs",
  external: ["typescript"],
  plugins: [
    {
      // The plugin always receives the editor's own TypeScript, and the bundle never loads a
      // second copy: the private parser's import resolves to the instance tsserver passed in.
      name: "editor-typescript",
      setup(build) {
        build.onResolve({ filter: /^relkit-typescript$/ }, () => ({
          path: "relkit-typescript",
          namespace: "editor-typescript",
        }));
        // The CLI modules the plugin shares (rename planner, check probes) import the private
        // parser; in the bundle they read the editor's TypeScript, which the plugin records.
        build.onLoad({ filter: /.*/, namespace: "editor-typescript" }, () => ({
          // The proxy has only a `get` trap: the shared modules read members of the parser, and
          // nothing enumerates, assigns or tests keys on it.
          contents: [
            `const { editorTypeScript } = require(${JSON.stringify(holder)});`,
            "module.exports = new Proxy({}, {",
            "  get: (_, key) => {",
            // The bundle's module interop asks for `__esModule` while it loads, before any hook.
            '    if (key === "__esModule") return undefined;',
            "    const typescript = editorTypeScript();",
            "    if (typescript === undefined)",
            '      throw new Error("RelKit\'s editor plugin read TypeScript before tsserver passed it in.");',
            "    return typescript[key];",
            "  },",
            "});",
          ].join("\n"),
          loader: "js",
          resolveDir: resolve(import.meta.dir, "../packages/cli/src"),
        }));
      },
    },
  ],
});
if (!result.success || result.outputs.length !== 1)
  throw new AggregateError(result.logs, "Editor plugin build failed.");
await Bun.write(
  resolve(import.meta.dir, "../packages/cli/dist/editor.cjs"),
  `${await result.outputs[0]!.text()}\nmodule.exports = module.exports.default;\n`,
);
