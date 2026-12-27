/** Builds direct-command syntax as pure metadata without acquiring domain services. */
import { Effect, Option } from "effect";
import { Command, Flag } from "effect/cli";
import {
  booleanArgs,
  booleanFlag,
  document,
  optionArgs,
  optionalChoice,
  optionalInteger,
  optionalString,
  stringArgument,
  type SelectInvocation,
} from "./cli-command-shared.js";
import { TIMED_COMMANDS } from "./timings/timings-stages.js";

/** Builds the six direct project command parsers without executing them.
 *
 * @param select - Records a parsed invocation.
 *
 * @returns Create, dev, check, build, start and doctor in root help order.
 */
export function basicCommands(select: SelectInvocation) {
  return [
    createCommand(select),
    projectCommand(select, "dev", true, true),
    projectCommand(select, "check"),
    projectCommand(select, "build"),
    projectCommand(select, "start", true),
    doctorCommand(select),
  ] as const;
}

/**
 * Builds creation syntax independently from project startup options.
 * @param select - Invocation recorder supplied by the root parser.
 * @returns Pure creation command with existing literal argument serialization.
 */
function createCommand(select: SelectInvocation) {
  const createPath = ["create"] as const;
  const create = document(
    Command.make(
      "create",
      {
        name: stringArgument(createPath, "name", false),
        template: optionalChoice(createPath, "template"),
        export: booleanFlag(createPath, "export"),
        directory: optionalString(createPath, "directory"),
        install: booleanFlag(createPath, "install"),
        noInstall: booleanFlag(createPath, "no-install"),
        git: booleanFlag(createPath, "git"),
        noGit: booleanFlag(createPath, "no-git"),
        examples: booleanFlag(createPath, "examples"),
        noExamples: booleanFlag(createPath, "no-examples"),
        agents: booleanFlag(createPath, "agents"),
        noAgents: booleanFlag(createPath, "no-agents"),
        forceEmpty: booleanFlag(createPath, "force-empty-directory"),
        strict: booleanFlag(createPath, "strict"),
      },
      (value) =>
        Effect.sync(() =>
          select("create", [
            ...(Option.isSome(value.name) ? [value.name.value] : []),
            ...optionArgs("template", value.template),
            ...booleanArgs("export", value.export),
            ...optionArgs("directory", value.directory),
            ...booleanArgs("install", value.install),
            ...booleanArgs("no-install", value.noInstall),
            ...booleanArgs("git", value.git),
            ...booleanArgs("no-git", value.noGit),
            ...booleanArgs("examples", value.examples),
            ...booleanArgs("no-examples", value.noExamples),
            ...booleanArgs("agents", value.agents),
            ...booleanArgs("no-agents", value.noAgents),
            ...booleanArgs("force-empty-directory", value.forceEmpty),
            ...booleanArgs("strict", value.strict),
          ]),
        ),
    ),
    createPath,
  );
  return create;
}

/** Builds one project parser with only its supported optional flags.
 *
 * @param select - Invocation recorder.
 * @param name - Command name.
 *
 * @param port - Includes the application port.
 * @param inspectorPort - Accepts the retired inspector port, which the command rejects.
 *
 * @returns A pure command retaining existing argument serialization.
 */
function projectCommand(
  select: SelectInvocation,
  name: "dev" | "check" | "build" | "start",
  port = false,
  inspectorPort = false,
) {
  const path = [name] as const;
  return document(
    Command.make(
      name,
      {
        projectRoot: optionalString(path, "project-root"),
        ...(port ? { port: optionalInteger(path, "port", true) } : {}),
        ...(inspectorPort ? { inspectorPort: retiredInteger("inspector-port") } : {}),
        ...(name === "build" ? { runtime: optionalChoice(path, "runtime") } : {}),
        ...(name === "check" ? { includeOutputs: booleanFlag(path, "include-outputs") } : {}),
        ...(TIMED_COMMANDS.has(name)
          ? { timings: booleanFlag(path, "timings"), noCache: booleanFlag(path, "no-cache") }
          : {}),
        ...(name === "dev"
          ? {
              logLevel: optionalChoice(path, "log-level"),
              verbose: booleanFlag(path, "verbose"),
              noColor: booleanFlag(path, "no-color"),
              prepare: booleanFlag(path, "prepare"),
              sendEmails: booleanFlag(path, "send-emails"),
              sendPush: booleanFlag(path, "send-push"),
            }
          : {}),
      },
      (value) =>
        Effect.sync(() =>
          select(name, [
            ...optionArgs("project-root", value.projectRoot),
            ...("port" in value ? optionArgs("port", value.port) : []),
            ...(value && "inspectorPort" in value
              ? optionArgs("inspector-port", value.inspectorPort)
              : []),
            ...(value && "runtime" in value ? optionArgs("runtime", value.runtime) : []),
            ...("includeOutputs" in value
              ? booleanArgs("include-outputs", value.includeOutputs)
              : []),
            ...("timings" in value ? booleanArgs("timings", value.timings) : []),
            ...("noCache" in value ? booleanArgs("no-cache", value.noCache) : []),
            ...("logLevel" in value ? optionArgs("log-level", value.logLevel) : []),
            ...("verbose" in value ? booleanArgs("verbose", value.verbose) : []),
            ...("noColor" in value ? booleanArgs("no-color", value.noColor) : []),
            ...("prepare" in value ? booleanArgs("prepare", value.prepare) : []),
            ...("sendEmails" in value ? booleanArgs("send-emails", value.sendEmails) : []),
            ...("sendPush" in value ? booleanArgs("send-push", value.sendPush) : []),
          ]),
        ),
    ),
    path,
  );
}

/** Builds prerequisite-selection syntax without probing the host.
 *
 * @param select - Invocation recorder.
 *
 * @returns The pure doctor command.
 */
function doctorCommand(select: SelectInvocation) {
  const path = ["doctor"] as const;
  return document(
    Command.make(
      "doctor",
      {
        projectRoot: optionalString(path, "project-root"),
        port: optionalInteger(path, "port", true),
        inspectorPort: retiredInteger("inspector-port"),
        noPorts: booleanFlag(path, "no-ports"),
      },
      (value) =>
        Effect.sync(() =>
          select("doctor", [
            ...optionArgs("project-root", value.projectRoot),
            ...optionArgs("port", value.port),
            ...optionArgs("inspector-port", value.inspectorPort),
            ...booleanArgs("no-ports", value.noPorts),
          ]),
        ),
    ),
    path,
  );
}

/**
 * Builds a retired integer flag: help leaves it out, and its command still explains the replacement.
 * @param name - Flag name.
 * @returns Optional integer syntax without help metadata.
 */
function retiredInteger(name: string) {
  return Flag.Int(name).pipe(Flag.withHidden, Flag.optional);
}
