/** Inputs and results of the startup check of store variables. */
import type { ApplicationGraph, ProviderBindingNode } from "../graph/index.js";

/** What the startup check reads. */
export interface StoreEnvironmentInput {
  readonly graph: ApplicationGraph;
  /** The application descriptor, whose `database` entries database services open from. */
  readonly application: unknown;
  /** Variable values, such as the process environment. */
  readonly values: Readonly<Record<string, unknown>>;
  /** Database services that open from a `database` entry, with the entry they name. */
  readonly databaseServices: readonly { readonly id: string; readonly connection?: string }[];
  /** Whether this is `relkit dev`, which names the commands that start the services. */
  readonly development: boolean;
}

/** One entry's connection: which fields need a value and the variables they read. */
export interface StoreConnection {
  /** `defineApp` key and entry, such as `cache.default`. */
  readonly entry: string;
  /** The graph binding, for a provider entry; absent for a `database` entry of a service. */
  readonly binding?: ProviderBindingNode;
  readonly required: Readonly<Record<string, boolean>>;
  readonly refs: Readonly<Record<string, { readonly name: string; readonly fallback?: string }>>;
}

/** A coded startup failure; its message lists entries and variable names, never values. */
export type StoreEnvironmentError = Error & {
  readonly code:
    | "RELKIT_PROVIDER_ENV_MISSING"
    | "RELKIT_PROVIDER_ENV_INCOMPLETE"
    | "RELKIT_STORAGE_SHARED_BUCKET"
    | "RELKIT_DATABASE_SHARED";
};
