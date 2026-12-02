/**
 * Type-checks a project in one in-process program of the CLI's private TypeScript 5.9 parser.
 * Prepared checks use it, because their input journal must observe every file that decides the
 * result and a separate process escapes it; so does a project that installs no compiler. Every
 * other check runs the project's own compiler and builds no program.
 */
import { Effect, Option } from "effect";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "../typescript-parser.js";
import { eventSourceDiagnosticsEffect } from "./event-source-diagnostics.js";
import { routeValidationRoot } from "./project-typecheck-config.js";
import { programDiagnostic } from "./project-typecheck-diagnostics.js";
import type { CheckRules } from "./project-typecheck.types.js";
import { ROUTE_MODULE_CHECKS_FILE } from "./route-module-checks.js";
import { routeModuleDiagnostics } from "./route-module-diagnostics.js";
import { TypecheckInputs } from "./typecheck-inputs.service.js";
import { unusedErrorDiagnosticsEffect } from "./unused-error-diagnostics.js";

/**
 * Checks a project without its own compiler.
 * @param projectRoot - Absolute project root for portable source paths.
 * @param generatedDirectory - Project-relative location of generated route declarations.
 * @param rules - Opt-in check rules from the tooling configuration.
 * @returns RelKit's diagnostics followed by the program's own.
 */
export const typecheckProgramEffect = Effect.fn("Compiler.typecheckProgram")(function* (
  projectRoot: string,
  generatedDirectory: string,
  rules: CheckRules,
) {
  const configPath = resolve(projectRoot, "tsconfig.json");
  if (!existsSync(configPath)) return [];
  const journal = yield* Effect.serviceOption(TypecheckInputs);
  const system = Option.isSome(journal) ? journal.value.system : ts.sys;
  const physicalRoot = system.realpath?.(projectRoot) ?? projectRoot;
  const loaded = ts.readConfigFile(configPath, system.readFile);
  if (Option.isSome(journal) && loaded.error)
    return [programDiagnostic(loaded.error, projectRoot, physicalRoot)];
  const parsed = ts.parseJsonConfigFileContent(
    loaded.config ?? {},
    system,
    dirname(configPath),
    { noEmit: true },
    configPath,
  );
  const routeChecks = resolve(projectRoot, generatedDirectory, ROUTE_MODULE_CHECKS_FILE);
  const hasRouteChecks = existsSync(routeChecks);
  const options = { ...parsed.options };
  if (hasRouteChecks && options.rootDir !== undefined)
    options.rootDir = routeValidationRoot(options.rootDir, routeChecks);
  const program = ts.createProgram({
    rootNames: [...parsed.fileNames, ...(hasRouteChecks ? [routeChecks] : [])],
    options,
    ...(Option.isSome(journal) ? { host: journal.value.host(options) } : {}),
    ...(parsed.projectReferences ? { projectReferences: parsed.projectReferences } : {}),
  });
  return [
    ...program
      .getSourceFiles()
      .flatMap((source) => routeModuleDiagnostics(program, source, projectRoot)),
    ...(yield* eventSourceDiagnosticsEffect(program, projectRoot)),
    ...(rules.unusedErrors === true
      ? yield* unusedErrorDiagnosticsEffect(program, projectRoot)
      : []),
    ...[...parsed.errors, ...ts.getPreEmitDiagnostics(program)].map((diagnostic) =>
      programDiagnostic(diagnostic, projectRoot, physicalRoot),
    ),
  ];
});
