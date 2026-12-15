/**
 * Names the operations `--timings` prints as stages, with the label each line shows. Other
 * observed operations (file reads, cleanup, parsing internals) are recorded but not printed; a
 * printed stage nests under the nearest printed ancestor. Durations other processes report use
 * the same names, so a stage reads the same whether it ran here or in the check worker. A span
 * that only contains others, such as the whole command, is simply not listed.
 */

/** Operation label to the stage label printed for it, in the order a start or build runs. */
export const TIMING_STAGES = {
  "cli.load": "load the CLI",
  "command.parse": "parse arguments",
  "cli.loadCommand": "load the command",
  "auth.staleGate": "check generated auth files",
  "dev.ports": "read ports from the configuration",
  "build.upToDate": "compare with the last build",
  "dev.initial.check": "initial check",
  "cache.lookup": "look up the cache",
  "cache.outcome": "cache:",
  "cache.linked": "linked packages:",
  "cache.store": "store the result in the cache",
  "dev.compiler.spawn": "start the check worker",
  "dev.compiler.check": "check in the worker",
  "dev.compiler.warm": "warm the check worker",
  "check.worker.load": "load the check worker",
  "check.stage.lookup": "check: look up the cache",
  "check.stage.prepare": "check: discover, evaluate, build the graph",
  "check.stage.compiler": "check: type-check",
  "project.check": "check",
  "project.readConfig": "load relkit.config.ts",
  "project.readSources": "read sources",
  "project.discoverySources": "list descriptor sources",
  "project.evaluate": "evaluate modules",
  "evaluator.load": "start the evaluator",
  "evaluator.child": "import modules in the evaluator",
  "project.normalize": "build the graph",
  "project.emitCheckResult": "write generated files",
  "compiler.typecheck": "type-check",
  "build.stage": "generate the server",
  "build.bundleServer": "bundle the server",
  "build.activate": "activate the output",
  "build.record": "record the build",
  "dev.session.acquire": "start the session",
  "dev.session.start": "start the server",
  "dev.generation.write": "write the generation",
  "dev.environment.resolve": "read .env files",
  "dev.candidate.start": "start the server process",
  "dev.candidate.prewarm": "wait for the warm server process",
  "dev.candidate.verify": "wait for readiness",
  "provider.ready": "provider ready",
} as const satisfies Readonly<Record<string, string>>;

/** Commands that accept `--timings`. */
export const TIMED_COMMANDS: ReadonlySet<string> = new Set(["dev", "check", "build"]);

/**
 * Tells whether an operation is a printed stage.
 * @param name - Operation label.
 * @returns True when the report prints it.
 */
export function isTimingStage(name: string): name is keyof typeof TIMING_STAGES {
  return Object.hasOwn(TIMING_STAGES, name);
}
