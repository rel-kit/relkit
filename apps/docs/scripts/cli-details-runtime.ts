/** Details of the commands that run, check, build or inspect an application. Sources are named above each entry. */
import { diagnostic, longRunning, migrateStatus, type CliDetails } from "./cli-details-shared.js";

export const cliDetailsRuntime: Readonly<Record<string, CliDetails>> = {
  // cli/src/main.ts (stop signals); commands/dev-logger.ts.
  dev: {
    exits: [["130", "You stopped the server with Ctrl+C; `143` after SIGTERM."]],
    json: longRunning("`relkit dev` runs until you stop it."),
    errors: [
      "RELKIT_DEV_USAGE",
      "RELKIT_DEV_COMPILE_FAILED",
      "RELKIT_AUTH_ENTITIES_STALE",
      "RELKIT_DEV_SEND_EMAILS_NO_ENTRY",
      "RELKIT_DEV_SEND_PUSH_NO_ENTRY",
      "RELKIT_EMAIL_LOCAL_OUTBOX",
      "RELKIT_PUSH_LOCAL_OUTBOX",
      "RELKIT_JOBS_SERVICE_SELECTED",
    ],
  },
  // cli/src/commands/inspector.ts.
  inspector: {
    exits: [["Any", "The UI's own exit status passes through."]],
    json: "`relkit inspector` starts the Inspector UI and prints no result object.",
    errors: [
      "RELKIT_INSPECTOR_USAGE",
      "RELKIT_INSPECTOR_MISSING",
      "RELKIT_INSPECTOR_NOT_FOUND",
      "RELKIT_INSPECTOR_INVALID",
    ],
  },
  // cli/src/commands/mcp.ts.
  mcp: {
    exits: [["0", "The MCP client closed the stream."]],
    json: "`relkit mcp` speaks the Model Context Protocol on stdio and prints no result object.",
    errors: [
      "RELKIT_MCP_USAGE",
      "RELKIT_MCP_NO_SESSION",
      "RELKIT_MCP_SESSION_AMBIGUOUS",
      "RELKIT_MCP_SESSION_LOST",
      "RELKIT_MCP_SERVER_MISSING",
    ],
  },
  // cli/src/command-project.ts; command-check-outputs.ts; commands/check-result.types.ts.
  check: {
    exits: [["1", "The check reported at least one error."]],
    json: `Prints the check result. Each generated file in \`outputs\` carries its \`path\`, a \`sha256\` hash and its size; \`content\` appears only with \`--include-outputs\`. ${diagnostic}\n\n\`\`\`ts\n{\n  ok: boolean;\n  activatable: boolean;\n  projectRoot: string;\n  generatedDirectory: string;\n  graphHash?: string;\n  diagnostics: Diagnostic[];\n  outputs: Record<string, { path?: string; sha256: string; bytes: number; content?: string }>;\n  config?: object;\n}\n\`\`\``,
    errors: [
      "RELKIT_CHECK_USAGE",
      "RELKIT_CHECK_FAILED",
      "RELKIT_AUTH_ENTITIES_STALE",
      "RELKIT_EMAIL_LOCAL_OUTBOX",
      "RELKIT_PUSH_LOCAL_OUTBOX",
      "RELKIT_JOBS_SERVICE_SELECTED",
    ],
  },
  // cli/src/commands/build.types.ts (BuildResult).
  build: {
    exits: [["1", "The build failed; nothing is published to `.relkit/build`."]],
    json: `Prints the build result. ${diagnostic}\n\n\`\`\`ts\n{\n  ok: boolean;\n  projectRoot: string;\n  buildDirectory: string;\n  graphHash?: string;\n  activationFingerprint?: object;\n  diagnostics: Diagnostic[];\n  artifacts: string[];\n}\n\`\`\``,
    errors: ["RELKIT_BUILD_USAGE", "RELKIT_BUILD_FAILED"],
  },
  // cli/src/command-start.ts.
  start: {
    exits: [["130", "You stopped the server with Ctrl+C; `143` after SIGTERM."]],
    json: `Prints one object when the server is ready, then keeps running. The server's own output goes to stderr.\n\n\`\`\`ts\n{ ok: true; url: string; port: number }\n\`\`\``,
    errors: ["RELKIT_START_USAGE", "RELKIT_START_BUILD_MISSING"],
  },
  // cli/src/commands/graph.types.ts; graph.ts.
  graph: {
    exits: [["1", "The graph file is missing or invalid, or a hash does not match."]],
    json: `Each subcommand prints its own object. \`print\` includes the whole application graph; \`diff\` also carries the fields of \`GraphDiff\` from \`relkit/graph\`.\n\n\`\`\`ts\n// graph print\n{ ok: true; command: "print"; graphPath: string; graphHash: string; graph: ApplicationGraph }\n\n// graph check\n{ ok: true; command: "check"; graphPath: string; graphHash: string; expectedHash?: string }\n\n// graph diff\n{\n  ok: true;\n  command: "diff";\n  beforePath: string;\n  afterPath: string;\n  beforeHash: string;\n  afterHash: string;\n  changes: GraphChange[];\n  hasBreakingChanges: boolean;\n  highestClassification: string | undefined;\n}\n\`\`\``,
    errors: [
      "RELKIT_GRAPH_USAGE",
      "RELKIT_GRAPH_FAILED",
      "RELKIT_GRAPH_NOT_FOUND",
      "RELKIT_GRAPH_INVALID",
      "RELKIT_GRAPH_HASH_INVALID",
      "RELKIT_GRAPH_HASH_MISMATCH",
      "RELKIT_GRAPH_VERSION_UNSUPPORTED",
      "RELKIT_GRAPH_MANIFEST_MISMATCH",
      "RELKIT_GRAPH_ID_COLLISION",
    ],
  },
  // cli/src/commands/env.ts, env.types.ts.
  env: {
    exits: [["1", "`env check` found a missing or invalid variable."]],
    json: `Each subcommand prints its own object. Values are never printed; \`items\` carries a status of \`"set"\`, \`"default"\`, \`"optional"\`, \`"missing"\` or \`"invalid"\`.\n\n\`\`\`ts\n// env check\n{\n  ok: boolean;\n  command: "check";\n  environment: string;\n  items: { name: string; status: string }[];\n  issues: { name: string; code: string; sensitive: boolean; message: string }[];\n}\n\n// env list\n{ ok: true; command: "list"; environment: string; items: { name: string; status: string }[] }\n\n// env explain\n{\n  ok: true;\n  command: "explain";\n  environment: string;\n  name: string;\n  type: string;\n  requiredIn: string[];\n  required: boolean;\n  hasDefault: boolean;\n  optional: boolean;\n  sensitive: boolean;\n  description?: string;\n}\n\n// env example\n{ ok: true; command: "example"; path: string; existing: boolean; written: boolean; content: string }\n\`\`\``,
    errors: [
      "RELKIT_ENV_USAGE",
      "RELKIT_ENV_FAILED",
      "RELKIT_ENV_INVALID",
      "RELKIT_ENV_NOT_FOUND",
      "RELKIT_ENV_UNKNOWN",
      "RELKIT_ENVIRONMENT_INVALID",
    ],
  },
  // cli/src/commands/jobs.ts, jobs-error.ts, jobs-rpc-core.ts.
  jobs: {
    exits: [["2", "`RELKIT_JOBS_USAGE`: an unknown subcommand or a missing required option."]],
    json: `\`jobs list\` reads the built manifest and prints \`{ command: "jobs list"; items: object[] }\`. Every other subcommand prints the JSON body that the running application's job service returns. \`runs watch\` prints one JSON value per run event until the run ends or you stop it.`,
    errors: [
      "RELKIT_JOBS_USAGE",
      "RELKIT_JOBS_FAILED",
      "RELKIT_JOBS_REQUEST_FAILED",
      "RELKIT_JOBS_SERVICE_SELECTED",
      "RELKIT_JOBS_MANIFEST_GRAPH_MISMATCH",
      "RELKIT_JOBS_MANIFEST_INVALID",
      "RELKIT_JOB_SUBMISSION_UNKNOWN",
    ],
  },
  // cli/src/commands/cache.ts, cache/cache-paths.ts.
  cache: {
    exits: [["2", "`RELKIT_CACHE_USAGE`: a subcommand other than `clear`."]],
    json: `\`\`\`ts\n// cache clear\n{ ok: true; removed: ".relkit/cache" }\n\`\`\``,
    errors: ["RELKIT_CACHE_USAGE"],
  },
  // cli/src/commands/doctor.ts, doctor.schemas.ts.
  doctor: {
    exits: [
      ["1", "At least one check failed."],
      [
        "2",
        "`RELKIT_DOCTOR_USAGE`: an unknown option, an invalid port or the retired `--inspector-port`.",
      ],
    ],
    json: `Prints one entry per check. \`details\` appears on some checks and never holds credential values.\n\n\`\`\`ts\n{\n  ok: boolean;\n  command: "doctor";\n  projectRoot: string;\n  checks: { name: string; ok: boolean; message: string; details?: object }[];\n}\n\`\`\``,
    errors: ["RELKIT_DOCTOR_USAGE", "RELKIT_DOCTOR_FAILED"],
  },
  // cli/src/commands/docker.ts, docker.types.ts.
  docker: {
    exits: [
      [
        "1",
        "A generated file exists with different content and you did not pass `--force` (`RELKIT_DOCKER_FILE_CONFLICT`); nothing is written.",
      ],
    ],
    json: `Prints what the command wrote. \`status\` is \`"created"\`, \`"replaced"\`, \`"unchanged"\`, \`"kept"\` or \`"updated"\`. \`note\` and \`missing\` appear only when the development services part has something to report.\n\n\`\`\`ts\n{\n  ok: true;\n  runtime: string;\n  packageManager: "bun" | "npm" | "pnpm";\n  lockfile: string;\n  files: { path: string; status: string }[];\n  note?: string;\n  missing?: { services: string; variables: string[] };\n}\n\`\`\``,
    errors: [
      "RELKIT_DOCKER_USAGE",
      "RELKIT_DOCKER_LOCKFILE_REQUIRED",
      "RELKIT_DOCKER_FILE_CONFLICT",
    ],
  },
  // cli/src/commands/service.ts, imports/contract-diff.ts, imports/registry-client.ts.
  service: {
    exits: [
      ["0", "`diff` exits 0 whatever it finds."],
      [
        "1",
        "The registry could not be reached, has no such package or version, or the version has no contract; or the name is not found.",
      ],
      ["2", "`RELKIT_SERVICE_USAGE`: a missing name, package or `--to`."],
    ],
    json: `\`\`\`ts\n// service diff\n{\n  ok: true;\n  service: string;\n  package: string;\n  from: string;\n  to: string;\n  actOn: { kind: string; name: string; note?: string; usedBy?: string[] }[];\n  removed: { kind: string; name: string; note?: string }[];\n  added: { kind: string; name: string; note?: string }[];\n}\n\n// service info\n{\n  ok: true;\n  package: string;\n  version: string;\n  source: "installed" | "registry";\n  contracts: Record<string, ExportContract>;\n  import?: string;\n  bindings?: { kind: string; label: string; entry: string }[];\n}\n\`\`\``,
    errors: [
      "RELKIT_SERVICE_USAGE",
      "RELKIT_SERVICE_UNKNOWN",
      "RELKIT_SERVICE_REGISTRY_UNREACHABLE",
      "RELKIT_SERVICE_REGISTRY_NOT_FOUND",
      "RELKIT_SERVICE_REGISTRY_CONTRACT",
    ],
  },
  // cli/src/commands/client.ts, client.types.ts, client-check.ts.
  client: {
    exits: [["2", "`RELKIT_CLIENT_USAGE`: a missing subcommand, base URL or `--out`."]],
    json: `\`\`\`ts\n// client pull\n{ directory: string; graphHash: string; files: string[] }\n\n// client check\n{ directory: string; publicFingerprint: string }\n\`\`\``,
    errors: [
      "RELKIT_CLIENT_USAGE",
      "RELKIT_CLIENT_URL_INVALID",
      "RELKIT_CLIENT_PULL_FAILED",
      "RELKIT_CLIENT_CONTRACT_MISSING",
      "RELKIT_CLIENT_CONTRACT_INVALID",
      "RELKIT_CLIENT_CONTRACT_DRIFT",
      "RELKIT_CLIENT_CONTRACT_TOO_LARGE",
      "RELKIT_CLIENT_PROTOCOL_UNSUPPORTED",
    ],
  },
};
