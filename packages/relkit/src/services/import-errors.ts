/**
 * The failures of `importService` (design D6, D7, D17 and D20, Labs), one tagged error per reason. Each
 * carries its catalog code and a message that names the import, the package and the fix. They are
 * thrown when an import's `service.ts` loads, which `relkit check` and startup both do.
 */
import { Data } from "effect";

/**
 * The importer's props do not match the export's schema.
 * @experimental
 */
export class ImportPropsInvalidError extends Data.TaggedError("ImportPropsInvalidError")<{
  /** The package's name. */
  readonly packageName: string;
  /** The path of each rejected prop, such as `callbackUrl`. */
  readonly paths: readonly string[];
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_PROPS_INVALID";
  override get message(): string {
    return `${this.code}: The props given to ${this.packageName} are invalid at ${this.paths.join(", ")}. Fix props in its importService call.`;
  }
}

/**
 * The export's props schema validates asynchronously, so props cannot be checked when `service.ts`
 * loads.
 * @experimental
 */
export class ImportPropsAsyncError extends Data.TaggedError("ImportPropsAsyncError")<{
  /** The package's name. */
  readonly packageName: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_PROPS_INVALID";
  override get message(): string {
    return `${this.code}: The props schema of ${this.packageName} validates asynchronously. Ask the package's author for a schema that validates synchronously.`;
  }
}

/**
 * A hook without a default has no implementation.
 * @experimental
 */
export class ImportHookMissingError extends Data.TaggedError("ImportHookMissingError")<{
  /** The package's name. */
  readonly packageName: string;
  /** The hook's word. */
  readonly hook: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_HOOK_MISSING";
  override get message(): string {
    return `${this.code}: ${this.packageName} requires the hook ${this.hook}, which has no default. Add hooks.${this.hook} with a handler to its importService call.`;
  }
}

/**
 * An option names something the export does not have, or has the wrong shape.
 * @experimental
 */
export class ImportOptionInvalidError extends Data.TaggedError("ImportOptionInvalidError")<{
  /** The package's name. */
  readonly packageName: string;
  /** The option, such as `hooks.getCustomer`. */
  readonly option: string;
  /** What is wrong with it. */
  readonly detail: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_OPTION_INVALID";
  override get message(): string {
    return `${this.code}: ${this.option} in the importService call of ${this.packageName} ${this.detail}.`;
  }
}

/**
 * The export's contract has a format this RelKit does not read.
 * @experimental
 */
export class ImportContractVersionError extends Data.TaggedError("ImportContractVersionError")<{
  /** The format the contract has. */
  readonly found: number;
  /** The format this RelKit reads. */
  readonly expected: number;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION";
  override get message(): string {
    return `${this.code}: The export's contract has format ${this.found}; this relkit reads format ${this.expected}. Upgrade relkit, or install a version of the package built for this one.`;
  }
}

/**
 * The package resolves its own copy of `relkit` instead of the application's.
 * @experimental
 */
export class ImportRuntimeCopyError extends Data.TaggedError("ImportRuntimeCopyError")<{
  /** The package's name. */
  readonly packageName: string;
  /** Where the package's copy is installed. */
  readonly copy: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_RUNTIME_COPY";
  override get message(): string {
    return `${this.code}: ${this.packageName} loads its own relkit from ${this.copy}. Declare relkit as a peer dependency of the package and install it once.`;
  }
}

/**
 * Two owners have the same member name or environment variable.
 * @experimental
 */
export class ImportConflictError extends Data.TaggedError("ImportConflictError")<{
  /** The shared name, such as `payments.refund` or `MOYASAR_SECRET_KEY`. */
  readonly name: string;
  /** Both owners, such as `the import of @acme/moyasar` and `src/services/payments/functions`. */
  readonly owners: readonly [string, string];
  /** How to resolve it. */
  readonly fix: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_CONFLICT";
  override get message(): string {
    return `${this.code}: ${this.name} belongs to both ${this.owners[0]} and ${this.owners[1]}. ${this.fix}`;
  }
}

/**
 * Every failure `importService` throws when its `service.ts` loads.
 * @experimental
 */
export type ImportError =
  | ImportPropsInvalidError
  | ImportPropsAsyncError
  | ImportHookMissingError
  | ImportOptionInvalidError
  | ImportContractVersionError
  | ImportRuntimeCopyError
  | ImportConflictError;
