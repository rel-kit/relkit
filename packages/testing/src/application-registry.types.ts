import type {
  FunctionRegistry,
  FunctionRegistryOptions,
  LoadedRuntimeIntegrationModule,
} from "relkit/engine";

/** Compiled graph, registry and native integration evidence acquired by an application. */
export interface TestApplicationArtifacts {
  readonly graph: FunctionRegistryOptions["graph"];
  readonly publicFingerprint: string;
  readonly registry: FunctionRegistry;
  readonly runtimeIntegrationModules: readonly LoadedRuntimeIntegrationModule[];
  /** The lazy template loaders of the application's emails, by descriptor id. */
  readonly emailTemplates?: Readonly<Record<string, unknown>>;
  /** The lazy template loaders of the application's PDFs, by descriptor id. */
  readonly pdfTemplates?: Readonly<Record<string, unknown>>;
}
