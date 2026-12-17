/** Supported artifact kinds accepted by relkit add. */
export const ADD_KINDS = [
  "service",
  "function",
  "error",
  "event",
  "event-function",
  "task",
  "job",
  "cache",
  "bucket",
  "tool",
  "prompt",
  "agent",
  "constants",
  "route",
  "middleware",
  "transform",
  "database",
  "auth",
  "inspector",
  "jobs",
  "events",
  "email",
  "pdf",
  "pdf-block",
] as const;
/** Supported relkit add artifact discriminant. */
export type AddKind = (typeof ADD_KINDS)[number];
/** Artifact kinds that can be included in a generic service scaffold. */
export type ServiceInclude = Exclude<
  AddKind,
  | "service"
  | "database"
  | "auth"
  | "inspector"
  | "jobs"
  | "events"
  | "middleware"
  | "transform"
  | "email"
  | "pdf"
  | "pdf-block"
>;
/** Provider a `relkit add jobs` or `relkit add events` request selects. */
export type DurableProvider = "postgres";
/** Supported HTTP method used by generated route mappings. */
export type RouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
/** Supported SQL dialect of authentication scaffolds. */
export type DatabaseDialect = "sqlite" | "postgresql" | "mysql";
/** The driver of a `relkit add database` service: the `database` entry it opens from. */
export type DatabaseDriver = "sqlite" | "postgres" | "mysql" | "mongo";
/** Project, installation and optional service selection shared by all add requests. */
export interface AddRequestBase {
  readonly projectRoot: string;
  readonly service?: string;
  readonly createService?: string;
  readonly install: boolean;
}
/**
 * Shared named-artifact fields combined with kind-specific options.
 * @typeParam Kind - Discriminant identifying the artifact kind.
 * @typeParam Options - Additional fields required by that artifact kind.
 */
type NamedRequest<Kind extends AddKind, Options = object> = AddRequestBase &
  Readonly<{ kind: Kind; name: string }> &
  Readonly<Options>;
/** Validated discriminated union of supported artifact scaffold requests. */
export type AddRequest =
  // `export` is `--export` (Labs): an exported service, re-exported by `src/index.ts`.
  | NamedRequest<"service", { full: boolean; include: readonly ServiceInclude[]; export?: true }>
  | NamedRequest<"function", { internal: boolean }>
  | NamedRequest<"error">
  | NamedRequest<"event", { internal: boolean; profile?: string }>
  | NamedRequest<
      "event-function",
      { event: string; delivery: "transient" | "durable"; profile?: string }
    >
  | NamedRequest<"task", { version: string; execution: "durable" | "retryable" }>
  | NamedRequest<"job", { target: string; profile?: string }>
  | NamedRequest<
      "cache",
      {
        profile?: string;
        provider?: "redis";
      }
    >
  | NamedRequest<
      "bucket",
      {
        profile?: string;
        provider?: "s3";
      }
    >
  | NamedRequest<
      "tool",
      {
        target: string;
        createFunction?: boolean;
        sideEffect: "none" | "read" | "write" | "external";
        approval: "never" | "on-write" | "always";
      }
    >
  | NamedRequest<"prompt", { text: readonly string[] }>
  | NamedRequest<
      "agent",
      {
        model?: string;
        tools: readonly string[];
        prompt?: string;
        instructions?: string;
      }
    >
  | NamedRequest<"constants">
  | (AddRequestBase & {
      readonly kind: "route";
      readonly path: string;
      readonly mode: "route" | "service-route";
      readonly maps: Readonly<Partial<Record<RouteMethod, string>>>;
    })
  | NamedRequest<"middleware", { path: string }>
  | NamedRequest<"transform">
  | (AddRequestBase & {
      readonly kind: "database";
      /** The entry function: `sqlite()` of `relkit/database` or `postgres()` of `@relkit/postgres`. */
      readonly driver: DatabaseDriver;
    })
  | (AddRequestBase & {
      readonly kind: "auth";
      readonly adapter: "better-auth";
      readonly databaseDialect: DatabaseDialect;
      readonly basePath: string;
    })
  /** Enables the development bridge and installs the project-local inspector UI. */
  | (AddRequestBase & { readonly kind: "inspector" })
  /** Adds a jobs or events provider profile, defaulting to it when no default exists. */
  | (AddRequestBase & {
      readonly kind: "jobs" | "events";
      readonly provider: DurableProvider;
      readonly profile?: string;
    })
  /**
   * An email descriptor and its template; `provider` adds the email entry when none exists.
   * @experimental Emails are Labs and can change in any release.
   */
  | NamedRequest<"email", TemplateChoice & { provider?: string }>
  /**
   * A PDF descriptor and its template.
   * @experimental PDFs are Labs and can change in any release.
   */
  | NamedRequest<"pdf", TemplateChoice>
  /**
   * A pdfcn block copied under `src/templates/pdfs/blocks/`; `overwrite` replaces files that exist.
   * @experimental PDFs are Labs and can change in any release.
   */
  | NamedRequest<"pdf-block", { overwrite: boolean }>;
/**
 * How an email or a PDF gets its template when the file of its name exists: `template` names
 * another file to create, and `shareTemplate` uses the existing one.
 * @experimental Emails and PDFs are Labs and can change in any release.
 */
export interface TemplateChoice {
  readonly template?: string;
  readonly shareTemplate?: boolean;
}
/** Stable warning category and user-facing message retained in plans and results. */
export interface ScaffoldWarning {
  readonly code: string;
  readonly message: string;
}
/** One ordered project-relative create/update operation with complete content and optional mode. */
export interface ScaffoldFileOperation {
  readonly path: string;
  readonly action: "create" | "update";
  readonly content: string;
  readonly mode?: number;
}
/** Complete conflict-checked request, ordered writes, concrete dependencies and follow-up details. */
export interface ScaffoldPlan {
  readonly request: AddRequest;
  readonly projectRoot: string;
  readonly operations: readonly ScaffoldFileOperation[];
  readonly dependencies: Readonly<Record<string, string>>;
  readonly artifacts: readonly Readonly<{
    kind: string;
    path: string;
    id: string;
    binding: string;
  }>[];
  readonly profiles: readonly Readonly<{ capability: string; name: string }>[];
  readonly warnings: readonly ScaffoldWarning[];
  readonly nextSteps: readonly string[];
  /** Lines the result states beside its changes, such as which email entry is used. */
  readonly notes?: readonly string[];
}
/** Public result of the requested post-mutation project check. */
export type ScaffoldVerification =
  | { readonly status: "passed"; readonly command: string }
  | { readonly status: "skipped"; readonly reason: string; readonly command: string };
/** Completed add transaction's files, packages, warnings, verification and next steps. */
export interface AddResult {
  readonly ok: true;
  readonly command: "add";
  readonly kind: AddKind;
  readonly projectRoot: string;
  readonly createdFiles: readonly string[];
  readonly updatedFiles: readonly string[];
  readonly installedPackages: readonly string[];
  readonly warnings: readonly ScaffoldWarning[];
  readonly verification: ScaffoldVerification;
  readonly nextSteps: readonly string[];
  /** Lines the result states beside its changes, such as which email entry is used. */
  readonly notes?: readonly string[];
}
/** Stable public diagnostic codes for scaffold failure categories. */
export const ADD_FAILURE_CODES = Object.freeze({
  usage: "RELKIT_ADD_USAGE",
  invalidProject: "RELKIT_ADD_INVALID_PROJECT",
  collision: "RELKIT_ADD_COLLISION",
  unsupportedSourceShape: "RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE",
  installation: "RELKIT_ADD_INSTALLATION_FAILED",
  validation: "RELKIT_ADD_VALIDATION_FAILED",
  cancellation: "RELKIT_ADD_CANCELLED",
  /** A flat-layout service at `src/templates` holds the folder emails and PDFs need. */
  templatesFolderTaken: "RELKIT_TEMPLATES_FOLDER_TAKEN",
  /** The pdfcn registry could not be read at the revision the CLI records. */
  pdfBlockRegistry: "RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE",
} as const);
/** Stable public diagnostic category of AddScaffoldError. */
export type AddFailureCode = (typeof ADD_FAILURE_CODES)[keyof typeof ADD_FAILURE_CODES];
/** Public scaffold failure retaining its stable code, name and category-specific exit status. */
export class AddScaffoldError extends Error {
  readonly exitCode: 1 | 2 | 130;
  /**
   * Creates a canonical add failure with its category-specific exit code.
   * @param code - Stable add failure category.
   * @param message - User-facing failure diagnostic.
   * @returns The canonical public error instance.
   */
  constructor(
    readonly code: AddFailureCode,
    message: string,
  ) {
    super(message);
    this.name = "AddScaffoldError";
    this.exitCode =
      code === ADD_FAILURE_CODES.usage ? 2 : code === ADD_FAILURE_CODES.cancellation ? 130 : 1;
  }
}
