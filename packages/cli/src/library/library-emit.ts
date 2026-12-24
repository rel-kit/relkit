/**
 * Writes the library output of a package (design D20, Labs). The project's own TypeScript compiles
 * `src` with declarations into `.relkit/library`, because the generated context registry brings
 * `relkit.config.ts` and the generated modules into the program; the folders left out are removed,
 * each built `export.ts` is stripped of its `dev` values and given its contract (the JavaScript
 * attaches it to the export, the declaration types the export as `ExportedService<Contract>`), and only
 * when every step has passed does the output replace `dist/`.
 */
import { join, posix } from "node:path";
import { Effect } from "effect";
import { cliAdapterError } from "../cli-errors.js";
import { projectCompilerCommand } from "../compiler/typescript-compiler.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProcess } from "../services/process.service.js";
import { withoutDevValues } from "./library-strip.js";

/** Where a library build writes before it replaces `dist/`. */
export function libraryStaging(projectRoot: string): string {
  return join(projectRoot, ".relkit", "library");
}

/**
 * Compiles `src` into the staging folder through a generated `tsconfig.library.json`.
 * @param options - The project root and the `src` folders to leave out; exported services cannot
 *   import them (`RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT`).
 * @returns The folder that holds `src`'s output; fails with the compiler's output.
 */
export const compileLibraryEffect = Effect.fn("Library.compile")(function* (options: {
  readonly projectRoot: string;
  readonly excluded: readonly string[];
}) {
  const { projectRoot, excluded } = options;
  const compiler = projectCompilerCommand(projectRoot);
  if (compiler === undefined)
    return yield* Effect.fail(
      cliAdapterError("library.compile", new Error("Install typescript to build a library.")),
    );
  const files = yield* CliFileSystem;
  const processes = yield* CliProcess;
  const config = join(projectRoot, ".relkit", "generated", "tsconfig.library.json");
  const staging = libraryStaging(projectRoot);
  yield* files.writeText(config, `${JSON.stringify(libraryConfig(excluded), null, 2)}\n`);
  yield* files.remove(staging);
  const [command, ...args] = compiler;
  const output = yield* processes.run({
    command: command!,
    args: [...args, "-p", config, "--pretty", "false"],
    cwd: projectRoot,
  });
  if (output.exitCode !== 0)
    return yield* Effect.fail(
      cliAdapterError(
        "library.compile",
        new Error(`${output.stdout}${output.stderr}`.trim() || "TypeScript failed."),
      ),
    );
  for (const folder of excluded) yield* files.remove(join(staging, folder));

  return join(staging, "src");
});

/**
 * The generated compiler options: the project's own, emitting JavaScript and declarations into the
 * staging folder, with the options that would write elsewhere or change the emitted text overridden.
 */
function libraryConfig(excluded: readonly string[]) {
  return {
    extends: "../../tsconfig.json",
    compilerOptions: {
      noEmit: false,
      emitDeclarationOnly: false,
      declaration: true,
      declarationDir: "../library",
      outDir: "../library",
      rootDir: "../..",
      composite: false,
      incremental: false,
      allowImportingTsExtensions: false,
      newLine: "lf",
      plugins: [],
      sourceMap: false,
      declarationMap: false,
    },
    files: ["context-registry.d.ts"],
    include: ["../../src/**/*.ts"],
    exclude: [
      "../../src/**/*.test.ts",
      "../../src/**/*.spec.ts",
      ...excluded.map((folder) => `../../${folder}/**`),
    ],
  };
}

/**
 * Strips a built `export.ts` of its `dev` values and gives it its contract, in its JavaScript and its
 * declaration.
 * @param options - The folder of `src`'s output, the project-relative `export.ts` and the contract as
 *   stable JSON.
 * @returns Nothing; fails when the file has no default export or its `dev` values cannot be cut.
 */
export const embedContractEffect = Effect.fn("Library.embed")(function* (options: {
  readonly built: string;
  readonly exportFile: string;
  readonly contract: string;
  /** The service's members, each with the source file that defines it (design D8). */
  readonly members: readonly {
    readonly name: string;
    readonly kind: string;
    readonly file: string;
  }[];
}) {
  const { built, exportFile, contract, members } = options;
  const types = memberTypes(exportFile, members);
  const files = yield* CliFileSystem;
  const base = join(built, posix.relative("src", exportFile).replace(/\.ts$/u, ""));
  const script = yield* files.readText(`${base}.js`);
  const declaration = yield* files.readText(`${base}.d.ts`);
  if (!/^export default /mu.test(script) || !DECLARATION.test(declaration))
    return yield* failEmbed(`${exportFile} has no default export to embed in.`);
  const stripped = withoutDevValues(script);
  if (!stripped.ok)
    return yield* failEmbed(
      `${exportFile} cannot ship without its dev values: ${stripped.reason}.`,
    );
  yield* files.writeText(
    `${base}.js`,
    `${stripped.text.replace(/^export default /mu, "const __relkit_export = ").trimEnd()}
import { attachExportContract as __relkit_attach, attachExportMembers as __relkit_members } from "relkit/services";
${memberImports(exportFile, members)}__relkit_attach(__relkit_export, ${contract});
__relkit_members(__relkit_export, [${members.map((member, index) => `{ name: ${JSON.stringify(member.name)}, kind: ${JSON.stringify(member.kind)}, module: __relkit_member_${index} }`).join(", ")}], import.meta.url);
export default __relkit_export;
`,
  );
  yield* files.writeText(
    `${base}.d.ts`,
    declaration.replace(
      DECLARATION,
      (_text, type: string) =>
        `declare const _default: import("relkit/services").ExportedService<${contract}, ${type}${types.entities}>${types.members};\nexport default _default;`,
    ),
  );
});

/**
 * The member types of a built declaration, each read from its module: every entity under its
 * registered key, so an import's accessors are typed, and every other member under
 * `"<kind>:<word>"`, so the importing application's registry types it. The members are joined to
 * `ExportedService` instead of passed to it, so an application on an earlier RelKit keeps the rest.
 */
function memberTypes(
  exportFile: string,
  members: readonly { readonly name: string; readonly kind: string; readonly file: string }[],
): { readonly entities: string; readonly members: string } {
  const lines = members.map(({ name, kind, file }) => {
    const word = name.slice(name.indexOf(".") + 1);
    const module = `typeof import(${JSON.stringify(relativeModule(exportFile, file))})`;
    return kind === "entity"
      ? {
          kind,
          text: `readonly ${JSON.stringify(word)}: import("relkit/services").EntityOfModule<${module}>`,
        }
      : {
          kind,
          text: `readonly ${JSON.stringify(`${kind}:${word}`)}: import("relkit/services").MemberOfModule<${module}, ${JSON.stringify(kind)}, ${JSON.stringify(word)}>`,
        };
  });
  const entities = lines.filter(({ kind }) => kind === "entity").map(({ text }) => text);
  const others = lines.filter(({ kind }) => kind !== "entity").map(({ text }) => text);
  return {
    entities: entities.length === 0 ? "" : `, { ${entities.join("; ")} }`,
    members: others.length === 0 ? "" : ` & { readonly "~members"?: { ${others.join("; ")} } }`,
  };
}

/** One namespace import per member module, relative to the built `export.js`. */
function memberImports(exportFile: string, members: readonly { readonly file: string }[]): string {
  return members
    .map((member, index) => {
      return `import * as __relkit_member_${index} from ${JSON.stringify(relativeModule(exportFile, member.file))};\n`;
    })
    .join("");
}

/** A member's built module, relative to the built `export.js`. */
function relativeModule(exportFile: string, file: string): string {
  const path = posix.relative(posix.dirname(exportFile), file).replace(/\.ts$/u, ".js");
  return path.startsWith(".") ? path : `./${path}`;
}

/** A failed embed. */
function failEmbed(message: string) {
  return Effect.fail(cliAdapterError("library.embed", new Error(message)));
}

/** The default export as TypeScript declares it, with `newLine` fixed to `lf`. */
const DECLARATION = /declare const _default: ([\s\S]*?);\nexport default _default;/u;

/**
 * Writes `index.js` and its declaration when the package has no `src/index.ts`: one named re-export
 * per exported service, under the service's name.
 * @param options - The project root, the folder of `src`'s output, and each export's binding and
 *   project-relative `export.ts`.
 * @returns Nothing.
 */
export const writeEntryEffect = Effect.fn("Library.entry")(function* (options: {
  readonly projectRoot: string;
  readonly built: string;
  readonly exports: readonly { readonly binding: string; readonly file: string }[];
}) {
  const files = yield* CliFileSystem;
  if (yield* files.exists(join(options.projectRoot, "src", "index.ts"))) return;
  const lines = options.exports.map(
    ({ binding, file }) =>
      `export { default as ${binding} } from "./${posix.relative("src", file).replace(/\.ts$/u, ".js")}";`,
  );
  const text = `${lines.join("\n")}\n`;
  yield* files.writeText(join(options.built, "index.js"), text);
  yield* files.writeText(join(options.built, "index.d.ts"), text);
});

/**
 * Replaces `dist/` with the finished output.
 * @param options - The project root and the folder of `src`'s output.
 * @returns Nothing.
 */
export const publishLibraryEffect = Effect.fn("Library.publish")(function* (options: {
  readonly projectRoot: string;
  readonly built: string;
}) {
  const files = yield* CliFileSystem;
  yield* files.remove(join(options.projectRoot, "dist"));
  yield* files.rename(options.built, join(options.projectRoot, "dist"));
});
