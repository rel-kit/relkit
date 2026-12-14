import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { typecheckProject } from "../../packages/cli/src/compiler/project-typecheck.js";
import {
  generateRouteModuleChecks,
  ROUTE_MODULE_CHECK_REFERENCES,
} from "../../packages/cli/src/compiler/route-module-checks.js";
import { CHECK_DIAGNOSTIC_SOURCES } from "./check-diagnostics-sources.js";

const repository = resolve(import.meta.dir, "../..");

/** Compilers of a project: TypeScript 7 is the workspace's, 5.9 the one RelKit's parser is built on. */
export const PROJECT_COMPILERS = {
  "5.9": join(repository, "tools/typescript-api/package.json"),
  "7": join(repository, "package.json"),
} as const;

/**
 * Deprecations read from syntax, which the fixture's routes and tools use on purpose. They do not
 * depend on the compiler version and are pinned in route-reference-deprecations.test.ts.
 */
const SYNTAX_DEPRECATIONS = new Set([
  "RELKIT_DEPRECATED_ROUTE_EXPORTS",
  "RELKIT_DEPRECATED_REFERENCE_IMPORTS",
]);

/** One diagnostic as the tests pin it. */
export interface PinnedDiagnostic {
  readonly code: string;
  readonly at: string;
  readonly message: string;
  readonly suggestion?: string;
}

/**
 * Type-checks the fixture with one compiler.
 * @param version - Compiler the project installs.
 * @param sources - Authored files by project path.
 * @returns The installed version and the `RELKIT_*` diagnostics by file, in reported order.
 */
export async function checkFixture(
  version: keyof typeof PROJECT_COMPILERS,
  sources: Readonly<Record<string, string>> = CHECK_DIAGNOSTIC_SOURCES,
) {
  const manifest = createRequire(PROJECT_COMPILERS[version]).resolve("typescript/package.json");
  const installed = (await Bun.file(manifest).json()) as { readonly version: string };
  await mkdir(join(repository, ".relkit"), { recursive: true });
  const root = await mkdtemp(join(repository, ".relkit/check-diagnostics-"));
  try {
    await mkdir(join(root, "node_modules"), { recursive: true });
    await symlink(dirname(manifest), join(root, "node_modules/typescript"));
    for (const [file, text] of Object.entries({ ...sources, ...generated(root, sources) })) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await writeFile(join(root, file), text);
    }
    const diagnostics = await typecheckProject(root);
    const byFile = new Map<string, PinnedDiagnostic[]>();
    for (const { code, file, line, column, message, suggestion } of diagnostics) {
      if (!code.startsWith("RELKIT_") || file === undefined || SYNTAX_DEPRECATIONS.has(code))
        continue;
      const entries = byFile.get(file) ?? [];
      byFile.set(file, entries);
      entries.push({
        code,
        at: `${line}:${column}`,
        message,
        ...(suggestion === undefined ? {} : { suggestion }),
      });
    }
    return { version: installed.version, byFile, diagnostics };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

/** Generated files and configuration a check finds in the project. */
function generated(root: string, sources: Readonly<Record<string, string>>) {
  return {
    ".relkit/generated/route-module-checks.ts": generateRouteModuleChecks(
      Object.keys(sources),
      root,
    ),
    ...Object.fromEntries(
      ROUTE_MODULE_CHECK_REFERENCES.map((file) => [`.relkit/generated/${file}`, "export {};\n"]),
    ),
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "Bundler",
        strict: true,
        skipLibCheck: true,
        noEmit: true,
        types: ["bun"],
      },
      files: [".relkit/generated/route-module-checks.ts"],
      include: ["src/**/*.ts"],
      exclude: ["node_modules", ".relkit"],
    }),
  };
}
