/**
 * The shapes `importService` keeps for one import (design D8 and D9, Labs): what it was given, what
 * its load-time checks resolved, and the instances it made once its service was named.
 */
import type { AccessRule } from "../contracts/access.types.js";
import type { ExportMember } from "./export-members.js";
import type { ExportedServiceAny } from "./export-service.types.js";

/**
 * Service names: the package's own on the left, the application's on the right.
 * @experimental
 */
export type ImportNameMap = ReadonlyMap<string, string>;

/**
 * One member of an import as the compiler and the manifest read it.
 * @experimental
 */
export interface ImportedMember {
  /** The property of the import's descriptor that holds it, `"<kind>:<word>"`. */
  readonly key: string;
  /** Its kind, such as `function`. */
  readonly kind: string;
  /** Its name in the package, such as `moyasar.charge`. */
  readonly packageName: string;
  /** Its name in the application, such as `payments.charge`. */
  readonly name: string;
  /** The instance. */
  readonly descriptor: object;
}

/**
 * One variable of an import: its name in the package and the application variable it reads.
 * @experimental
 */
export interface ImportVariable {
  /** The name the package reads, such as `MOYASAR_SECRET_KEY`. */
  readonly name: string;
  /** The application variable that holds it; the same name unless `env` renames it. */
  readonly source: string;
  /** Whether startup fails without it. */
  readonly required: boolean;
}

/**
 * What `importService` checked when its `service.ts` loaded.
 * @experimental
 */
export interface ImportState {
  /** The export. */
  readonly exported: ExportedServiceAny;
  /** The options as given. */
  readonly options: Readonly<Record<string, unknown>>;
  /** The export's members, from its built modules. */
  readonly members: readonly ExportMember[];
  /** The package's npm name, such as `@acme/moyasar`, else the export's service name. */
  readonly packageName: string;
  /** The props, validated against the export's schema with defaults applied. */
  readonly props: Readonly<Record<string, unknown>>;
  /** The import's variables. */
  readonly variables: readonly ImportVariable[];
  /** Access rules by public function word. */
  readonly access: Readonly<Record<string, AccessRule<never, unknown>>>;
  /** What the mounting call keeps for its members beside the props, such as a function it was given. */
  readonly settings?: object | undefined;
  /** The instances, once the service is named. */
  made?: { readonly name: string; readonly members: ReadonlyMap<string, ImportedMember> };
}
