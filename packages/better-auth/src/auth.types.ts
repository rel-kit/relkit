/** Describes the server authentication bridge using actual native SDK contracts.
 * Portable lazy declarations remain in declaration.types.
 */
import type { Auth, BetterAuthOptions } from "better-auth";
import type { Effect, ManagedRuntime } from "effect";
import type { AuthFailure } from "./auth.errors.js";
import type { RelkitAuthDatabase } from "./relkit-adapter.js";
import type { AuthService } from "./auth.service.js";
import type { BetterAuthServiceOptions } from "./declaration.types.js";
export type {
  BetterAuthServiceOptions,
  BetterAuthHandler,
  BetterAuthRegistration,
  BetterAuthServiceDescriptor,
  InferBetterAuthSession,
} from "./declaration.types.js";

/** Borrowed database: a `relkit/database` service through RelKit's adapter. */
export type AuthDatabase = RelkitAuthDatabase;

/** Runtime dependencies captured once when constructing a native auth service. */
export interface AuthConfiguration {
  /** Native options; an instance's options may carry their own `database` and `basePath`. */
  readonly options: BetterAuthServiceOptions | BetterAuthOptions;
  /** The database service; unused when the options bring their own `database`. */
  readonly database: AuthDatabase | undefined;
  readonly basePath: string;
}

/** Replaceable SDK construction contract; expected SDK failures retain their cause. */
export interface AuthFactoryInterface {
  /**
   * Constructs native auth during service acquisition.
   * @param options - Native options including the owner-supplied database adapter.
   * @returns Lazy factory effect retaining expected SDK failures as AuthFailure.
   */
  readonly create: (options: BetterAuthOptions) => Effect.Effect<Auth<any>, AuthFailure>;
}

/** Effect-native operations sharing one native SDK instance. */
export interface AuthServiceInterface {
  /**
   * Executes native routing.
   * @param request - Unmodified native Request, including its cancellation signal.
   * @returns Lazy response effect; SDK failures retain their original cause.
   */
  readonly handler: (request: Request) => Effect.Effect<Response, AuthFailure>;

  /**
   * Executes a native endpoint with its original arguments and callable metadata.
   * @param method - Native API property; diagnostics normalize it to bounded labels.
   * @param args - Native arguments passed without inspecting sensitive payloads.
   * @returns Lazy opaque native result, with SDK typed failures.
   */
  readonly api: (method: string, args: readonly unknown[]) => Effect.Effect<unknown, AuthFailure>;
}

/**
 * Server-only declaration state: the managed owner, rather than a mutable Promise.
 * @typeParam Options - Options retained by the original authoring declaration.
 */
export interface BetterAuthRuntime<Options extends BetterAuthServiceOptions> {
  readonly options: Options;
  activation: ManagedRuntime.ManagedRuntime<AuthService, AuthFailure> | undefined;
  handle: ((request: Request) => Promise<Response>) | undefined;
}
