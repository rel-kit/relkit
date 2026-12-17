/**
 * Builds the type check of a project: reads its authored files, writes the probe files and the
 * configuration that lists them beside the project's own files.
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import ts from "../../typescript-parser.js";
import { checkConfigPath, probeConfig } from "../project-typecheck-config.js";
import { isRouteModule } from "../route-source-checks.js";
import { ROUTE_MODULE_CHECKS_FILE } from "../route-module-checks.js";
import type { CheckRules } from "../project-typecheck.types.js";
import { readAuthoredSources, type AuthoredSources } from "./authored-sources.js";
import { scanEventSource, type ProbeQuestion } from "./event-scan.js";
import { ProbeBuilder, specifier } from "./probe-builder.js";
import { probeCopy, questionKey } from "./probe-copy.js";
import { PROBE_PRELUDE, PROBE_PRELUDE_SOURCE } from "./probe-prelude.js";
import type { CheckProbePlan } from "./probe.types.js";
import { planRouteModule } from "./route-probes.js";
import { unusedErrorFindings } from "./unused-errors.js";
import { handlerFindings } from "./handler-checks.js";
import { handleOutsideFindings } from "./handle-outside-checks.js";
import { errorInstanceFindings } from "./error-instance-checks.js";
import { routeExportFindings } from "./route-export-deprecation.js";
import { referenceImportFindings } from "./reference-import-deprecation.js";
import { envBuilderFindings } from "./env-builder-deprecation.js";
import { agentModelFindings } from "./agent-model-deprecation.js";
import { agentSubpathFindings } from "./agent-subpath-deprecation.js";
import { handleKeyFindings } from "./handle-key-deprecation.js";
import { exportScope } from "./export-scope.js";
import { exportServiceFindings } from "./export-service-checks.js";
import { exportProjectFindings } from "./export-props-checks.js";
import { exportEnvFindings } from "./export-env-checks.js";

/**
 * Plans the check of one project and writes its probe files.
 * @param projectRoot - Absolute project root.
 * @param generatedDirectory - Project-relative directory of the generated registries.
 * @param rules - Opt-in check rules.
 * @returns The plan; without a `tsconfig.json`, undefined.
 */
export function planProjectCheck(
  projectRoot: string,
  generatedDirectory: string,
  rules: CheckRules,
): CheckProbePlan | undefined {
  const configPath = resolve(projectRoot, "tsconfig.json");
  if (!existsSync(configPath)) return undefined;
  const loaded = ts.readConfigFile(configPath, ts.sys.readFile);
  // The project's compiler reports configuration errors itself, with its own option set.
  const parsed = ts.parseJsonConfigFileContent(
    loaded.config ?? {},
    ts.sys,
    dirname(configPath),
    { noEmit: true },
    configPath,
  );
  const checks = resolve(projectRoot, generatedDirectory, ROUTE_MODULE_CHECKS_FILE);
  const routeChecks = existsSync(checks) ? checks : undefined;
  const authored = readAuthoredSources(
    [...parsed.fileNames, ...(routeChecks === undefined ? [] : [routeChecks])],
    parsed.options,
  );
  const directory = join(resolve(projectRoot, generatedDirectory), "..", `check-${randomUUID()}`);
  const builder = new ProbeBuilder(projectRoot, directory);
  planRoutes(authored, builder, routeChecks);
  if (authored.eventFunctions) planEvents(authored, builder);
  if (rules.unusedErrors === true)
    for (const source of authored.files.values())
      builder.diagnostics.push(...unusedErrorFindings(source, authored, projectRoot));
  // check.dependencyUnused, check.handleInHandler and check.handleOutsideStartup: their levels are
  // applied to the findings.
  // check.deprecated: `new <error>(...)` and the `fail` helper in handlers, `defineRoute` and
  // `defineServiceRoutes`, references written as imports where a name goes, `env`, and handle reads
  // by stored ID, an agent's string `model` without `connection`, and per-file agents paths.
  for (const source of authored.files.values())
    builder.diagnostics.push(
      ...handlerFindings(source, authored, projectRoot),
      ...handleOutsideFindings(source, authored, projectRoot),
      ...errorInstanceFindings(source, authored, projectRoot),
      ...routeExportFindings(source, authored, projectRoot),
      ...referenceImportFindings(source, authored, projectRoot),
      ...envBuilderFindings(source, projectRoot),
      ...handleKeyFindings(source, projectRoot),
      ...agentModelFindings(source, projectRoot),
      ...agentSubpathFindings(source, projectRoot),
    );
  // Exported services (Labs): the rules run only here, when the type-check is planned (a check-
  // cache miss, or a hit whose type-check verdict missed), and a project without an export.ts stops
  // at the scope.
  const exported = exportScope(authored, projectRoot);
  if (exported.services.size > 0)
    builder.diagnostics.push(
      ...exportServiceFindings(exported),
      ...exportProjectFindings(exported),
      ...exportEnvFindings(exported).diagnostics,
    );
  builder.finish();
  const projectConfigPath = checkConfigPath(configPath, parsed, routeChecks);
  const { probes, findings, pathInputs, handlers, diagnostics, files } = builder;
  const plan = { projectConfigPath, probes, findings, pathInputs, handlers, diagnostics };
  if (files.size === 0) return { ...plan, configPath: projectConfigPath };
  mkdirSync(directory, { recursive: true });
  files.set(`${PROBE_PRELUDE}.ts`, PROBE_PRELUDE_SOURCE);
  for (const [name, text] of files) writeFileSync(join(directory, name), text);
  const probeConfigPath = join(directory, "tsconfig.json");
  const config = probeConfig(configPath, parsed, probeConfigPath, [
    ...(routeChecks === undefined ? [] : [routeChecks]),
    ...[...files.keys()].map((name) => join(directory, name)),
  ]);
  writeFileSync(probeConfigPath, `${JSON.stringify(config, null, 2)}\n`);
  return { ...plan, directory, configPath: probeConfigPath };
}

/** Adds the probes of every route module in the program. */
function planRoutes(
  authored: AuthoredSources,
  builder: ProbeBuilder,
  routeChecks: string | undefined,
): void {
  const generated = routeChecks === undefined ? "" : readFileSync(routeChecks, "utf8");
  for (const [file, { source }] of authored.files) {
    if (!isRouteModule(file)) continue;
    const module =
      routeChecks === undefined
        ? undefined
        : `import(${JSON.stringify(specifier(dirname(routeChecks), file))})`;
    planRouteModule(source, builder, module !== undefined && generated.includes(module));
  }
}

/** Adds the diagnostics and probes of every event function and its targets. */
function planEvents(authored: AuthoredSources, builder: ProbeBuilder): void {
  let copies = 0;
  for (const [file, source] of authored.files) {
    const { diagnostics, targets, handlers } = scanEventSource(
      source,
      authored,
      builder.projectRoot,
    );
    builder.diagnostics.push(...diagnostics);
    const questions: readonly ProbeQuestion[] = [
      ...targets.map(({ node }) => targetOf(node)),
      ...handlers.flatMap(({ parts }) => parts),
    ];
    if (questions.length === 0) continue;
    const local = relative(builder.projectRoot, file);
    const inside = !local.startsWith("..") && !isAbsolute(local);
    const copy = probeCopy(source, questions, builder.directory, inside);
    const name = `source-${copies++}${file.slice(file.lastIndexOf("."))}`;
    builder.files.set(name, copy.text);
    const probes = new Map<string, number>();
    for (const [key, { line, column }] of copy.positions)
      probes.set(key, builder.position(name, line, column));
    const probeOf = (question: ProbeQuestion) => probes.get(questionKey(question)) ?? [];
    for (const { node, within, diagnostic, fallback } of targets) {
      const probe = probes.get(questionKey(targetOf(node)));
      if (probe === undefined) continue;
      const unless = within.flatMap((outer) => probeOf(targetOf(outer)));
      builder.findings.push({ probe, unless, diagnostic, fallback });
    }
    for (const { parts, diagnostic } of handlers)
      builder.handlers.push({ parts: parts.flatMap(probeOf), diagnostic });
  }
}

const targetOf = (node: ts.Expression): ProbeQuestion => ({ rule: "target", node });
