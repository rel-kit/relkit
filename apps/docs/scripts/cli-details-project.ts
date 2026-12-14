/** Details of the commands that create, change or migrate a project. Sources are named above each entry. */
import { diagnostic, longRunning, migrateStatus, type CliDetails } from "./cli-details-shared.js";

export const cliDetailsProject: Readonly<Record<string, CliDetails>> = {
  // create-relkit/src/generate-types.ts (GenerateProjectResult); scaffold-mutations.ts.
  create: {
    exits: [
      [
        "2",
        "The name, template or options are invalid (`RELKIT_CLI_USAGE`, `RELKIT_CREATE_USAGE`).",
      ],
    ],
    json: `Prints the created project:\n\n\`\`\`ts\n{\n  ok: true;\n  command: "create";\n  name: string;\n  template: string;\n  destination: string;\n  files: string[];\n  installed: boolean;\n  gitInitialized: boolean;\n  additions: AddResult[];\n  warnings: { code: string; message: string }[];\n  nextSteps: object;\n}\n\`\`\``,
    errors: [
      "RELKIT_CREATE_USAGE",
      "RELKIT_CREATE_NAME_INVALID",
      "RELKIT_CREATE_TEMPLATE_INVALID",
      "RELKIT_CREATE_TEMPLATE_MISSING",
      "RELKIT_CREATE_DESTINATION_EXISTS",
      "RELKIT_CREATE_DESTINATION_INVALID",
      "RELKIT_CREATE_DESTINATION_NOT_EMPTY",
      "RELKIT_CREATE_DESTINATION_UNSAFE",
      "RELKIT_CREATE_UNTESTED",
      "RELKIT_CREATE_CANCELLED",
      "RELKIT_CREATE_FAILED",
    ],
  },
  // create-relkit/src/add-types.ts (AddResult); scaffold-mutations.ts.
  add: {
    exits: [["130", "You declined the planned changes (`RELKIT_ADD_CANCELLED`)."]],
    json: `Prints what the scaffold changed. Every subcommand prints the same shape:\n\n\`\`\`ts\n{\n  ok: true;\n  command: "add";\n  kind: string;\n  projectRoot: string;\n  createdFiles: string[];\n  updatedFiles: string[];\n  installedPackages: string[];\n  warnings: { code: string; message: string }[];\n  verification: object;\n  nextSteps: string[];\n}\n\`\`\``,
    errors: [
      "RELKIT_ADD_USAGE",
      "RELKIT_ADD_INVALID_PROJECT",
      "RELKIT_ADD_COLLISION",
      "RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE",
      "RELKIT_ADD_INSTALLATION_FAILED",
      "RELKIT_ADD_VALIDATION_FAILED",
      "RELKIT_ADD_CANCELLED",
    ],
  },
  // cli/src/auth/auth.schemas.ts (AuthResponse).
  remove: {
    exits: [["2", "A usage or configuration error. `1` is an operational failure."]],
    json: `\`relkit remove auth <plugin>\` prints the auth result. \`migration\` is absent when nothing changed, and \`destructive\` is \`true\` when the migration drops tables or columns and must be applied by hand.\n\n\`\`\`ts\n{\n  ok: true;\n  command: "remove auth";\n  config: string;\n  entities: string;\n  plugin?: string;\n  configChanged: boolean;\n  registered: boolean;\n  changes: { name: string; table: string; change: "added" | "changed" | "removed"; fields: string[] }[];\n  migration?: string;\n  destructive?: boolean;\n}\n\`\`\``,
    errors: [
      "RELKIT_AUTH_CONFIG",
      "RELKIT_AUTH_FIELD_UNSUPPORTED",
      "RELKIT_AUTH_ENTITIES_STALE",
      "RELKIT_DB_CONFIG",
      "RELKIT_DB_DEPENDENCY",
      "RELKIT_DB_HISTORY",
      "RELKIT_DB_MIGRATE_FAILED",
    ],
  },
  // cli/src/commands/rename.ts; cli/src/rename.
  rename: {
    exits: [
      [
        "1",
        "The rename was refused, needs --accept-identity-change, or an edit failed and every file was restored.",
      ],
    ],
    json: `\`relkit rename\` prints the rename:\n\n\`\`\`ts\n{\n  ok: boolean;\n  status: "preview" | "committed";\n  move?: { from: string; to: string };\n  edits: { file: string; line: number; text: string }[];\n  keyedBy?: string;\n  identityChange?: string;\n  receipt?: string;\n}\n\`\`\``,
    errors: [
      "RELKIT_RENAME_USAGE",
      "RELKIT_RENAME_UNKNOWN",
      "RELKIT_RENAME_INVALID",
      "RELKIT_RENAME_MAP_SERVICE",
      "RELKIT_RENAME_TAKEN",
      "RELKIT_RENAME_SERVICE",
      "RELKIT_RENAME_IDENTITY",
      "RELKIT_MIGRATE_DIRTY",
      "RELKIT_MIGRATE_CONCURRENT_EDIT",
      "RELKIT_MIGRATE_RECOVERY_CONFLICT",
    ],
  },
  // cli/src/commands/migrate.ts; migration/code-migration.types.ts, layout.types.ts, migrate-failure.ts.
  migrate: {
    exits: [["1", "The migration was refused or findings remain that block it."]],
    json: `\`relkit migrate\` prints the code migration:\n\n\`\`\`ts\n{\n  ok: boolean;\n  status: string;\n  changes: { path: string; created: boolean; rules: string[] }[];\n  findings: object[];\n  receipt?: string;\n  nextSteps: string[];\n}\n\`\`\`\n\n\`relkit migrate layout\` prints the layout migration:\n\n\`\`\`ts\n{\n  ok: boolean;\n  status: string;\n  layout: string | null;\n  moves: object[];\n  edits: { from: string; to: string }[];\n  warnings: object[];\n  conflicts: object[];\n  verification: "not-run" | "passed";\n  receipt?: string;\n  nextSteps: string[];\n}\n\`\`\`\n\n${migrateStatus} A refused layout run prints this object with \`ok: false\` and \`status: "refused"\` instead of the failure object.`,
    errors: [
      "RELKIT_MIGRATE_USAGE",
      "RELKIT_MIGRATE_INVALID_PROJECT",
      "RELKIT_MIGRATE_DIRTY",
      "RELKIT_MIGRATE_CONCURRENT_EDIT",
      "RELKIT_MIGRATE_CONTRACT_UNAVAILABLE",
      "RELKIT_MIGRATE_RECEIPT_INVALID",
      "RELKIT_MIGRATE_RECOVERY_CONFLICT",
      "RELKIT_LAYOUT_USAGE",
      "RELKIT_LAYOUT_INVALID_PROJECT",
      "RELKIT_LAYOUT_DIRTY",
      "RELKIT_LAYOUT_ACTIVE_DEV",
      "RELKIT_LAYOUT_CONFLICT",
      "RELKIT_LAYOUT_CONCURRENT_EDIT",
      "RELKIT_LAYOUT_CONTRACT_CHANGED",
      "RELKIT_LAYOUT_DESTINATION_EXISTS",
      "RELKIT_LAYOUT_GIT_UNAVAILABLE",
      "RELKIT_LAYOUT_CHECK_FAILED",
      "RELKIT_LAYOUT_TYPECHECK_FAILED",
      "RELKIT_LAYOUT_PROCESS_INSPECTION_UNAVAILABLE",
      "RELKIT_LAYOUT_RECEIPT_INVALID",
      "RELKIT_LAYOUT_RECOVERY_CONFLICT",
      "RELKIT_LAYOUT_FAILED",
    ],
  },
  // cli/src/database/migrate.schemas.ts (MigrateResponse); main.ts.
  db: {
    exits: [
      ["1", "An operational failure, such as a failed migration."],
      ["2", "A usage or configuration error."],
      ["130", "The migration was interrupted; nothing is rolled back for you."],
    ],
    json: `\`relkit db migrate\` prints the migration result. With \`--json\`, progress output goes to stderr so stdout stays one object. The optional fields depend on the action: \`file\`, \`recorded\` and \`existing\` for \`create\`; \`applied\` for \`up\`; \`reverted\` for \`down\`; \`executed\`, \`pending\`, \`unknown\` and \`drift\` for \`status\`.\n\n\`\`\`ts\n{\n  ok: true;\n  command: "db migrate create" | "db migrate up" | "db migrate down" | "db migrate status";\n  database: string;\n  dialect: "sqlite" | "postgres" | "mysql" | "mongo";\n  migrationPath: string;\n  file?: string;\n  recorded?: boolean;\n  existing?: boolean;\n  applied?: string[];\n  reverted?: string[];\n  executed?: string[];\n  pending?: string[];\n  unknown?: string[];\n  drift?: boolean;\n}\n\`\`\``,
    errors: [
      "RELKIT_DB_CONFIG",
      "RELKIT_DB_DEPENDENCY",
      "RELKIT_DB_HISTORY",
      "RELKIT_DB_MIGRATE_FAILED",
      "RELKIT_DB_MIGRATION_PENDING",
      "RELKIT_DB_SCHEMA_DRIFT",
    ],
  },
  // cli/src/auth/auth.schemas.ts (AuthResponse).
  auth: {
    exits: [["2", "A usage or configuration error. `1` is an operational failure."]],
    json: `\`relkit auth generate\` prints the auth result. \`migration\` is absent when nothing changed.\n\n\`\`\`ts\n{\n  ok: true;\n  command: "auth generate";\n  config: string;\n  entities: string;\n  configChanged: boolean;\n  registered: boolean;\n  changes: { name: string; table: string; change: "added" | "changed" | "removed"; fields: string[] }[];\n  migration?: string;\n}\n\`\`\``,
    errors: [
      "RELKIT_AUTH_CONFIG",
      "RELKIT_AUTH_FIELD_UNSUPPORTED",
      "RELKIT_AUTH_ENTITIES_STALE",
      "RELKIT_DB_CONFIG",
      "RELKIT_DB_DEPENDENCY",
      "RELKIT_DB_HISTORY",
      "RELKIT_DB_MIGRATE_FAILED",
    ],
  },
};
