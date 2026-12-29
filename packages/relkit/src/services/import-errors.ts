/**
 * The failures of `importService` (design D6, D7, D17 and D20, Labs), one tagged error per reason. Each
 * carries its catalog code, a message that names the import and the package, and the fix on `failure`. They are
 * thrown when an import's `service.ts` loads, which `relkit check` and startup both do.
 */
import { Data } from "effect";
import { codedFailure, type Failure } from "../diagnostics/failure/index.js";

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
    return `The props given to ${this.packageName} are invalid at ${this.paths.join(", ")}.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    return codedFailure({
      code: this.code,
      message: this.message,
      fix: { text: "Fix props in its importService call." },
    });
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
    return `The props schema of ${this.packageName} validates asynchronously.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    return codedFailure({
      code: this.code,
      message: this.message,
      fix: { text: "Ask the package's author for a schema that validates synchronously." },
    });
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
    return `${this.packageName} requires the hook ${this.hook}, which has no default.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    return codedFailure({
      code: this.code,
      message: this.message,
      fix: { text: `Add hooks.${this.hook} with a handler to its importService call.` },
    });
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
    return `${this.option} in the importService call of ${this.packageName} ${this.detail}.`;
  }
  /** The record the printer reads. The catalog holds the fix. */
  get failure(): Failure {
    return codedFailure({ code: this.code, message: this.message });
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
    return `The export's contract has format ${this.found}; this relkit reads format ${this.expected}.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    return codedFailure({
      code: this.code,
      message: this.message,
      found: String(this.found),
      expected: String(this.expected),
      fix: { text: "Upgrade relkit, or install a version of the package built for this one." },
    });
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
    return `${this.packageName} loads its own relkit from ${this.copy}.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    return codedFailure({
      code: this.code,
      message: this.message,
      fix: { text: "Declare relkit as a peer dependency of the package and install it once." },
    });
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
    return `${this.name} belongs to both ${this.owners[0]} and ${this.owners[1]}.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    return codedFailure({ code: this.code, message: this.message, fix: { text: this.fix } });
  }
}

/**
 * An import's export needs a sibling export of its package, and no folder of the application
 * imports that sibling, or `services` names a folder that does not.
 * @experimental
 */
export class ImportSiblingMissingError extends Data.TaggedError("ImportSiblingMissingError")<{
  /** The importing service, such as `billing`. */
  readonly service: string;
  /** The package's name. */
  readonly packageName: string;
  /** The sibling export, such as `moyasar`. */
  readonly sibling: string;
  /** The folder `services` names for it, when it names one. */
  readonly folder?: string;
}> {
  /** The diagnostic code of this failure. */
  readonly code = "RELKIT_SERVICE_IMPORT_SIBLING_MISSING";
  override get message(): string {
    const found =
      this.folder === undefined
        ? `no folder of this application imports ${this.sibling}`
        : `services.${this.sibling} names ${this.folder}, and that folder does not import ${this.sibling}`;
    return `${this.service} imports an export of ${this.packageName} that calls its sibling ${this.sibling}, and ${found}.`;
  }
  /** The record the printer reads. */
  get failure(): Failure {
    const text = `Import ${this.sibling} from ${this.packageName} in a service folder of its own, such as src/services/${this.sibling}/service.ts.`;

    return codedFailure({ code: this.code, message: this.message, fix: { text } });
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
  | ImportConflictError
  | ImportSiblingMissingError;
