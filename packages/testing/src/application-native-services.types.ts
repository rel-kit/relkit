/** Better Auth contracts reachable only through the selected testing helper. */
import type { activateBetterAuthService, RelkitAuthDatabase } from "@relkit/better-auth";
import type { DescriptorAny, SourceLocationError } from "relkit/contracts";
import type { Effect } from "effect";

export type NativeDatabase = RelkitAuthDatabase;
export type NativeAuth = Awaited<ReturnType<typeof activateBetterAuthService>>;
export type AuthDeclaration = Parameters<typeof activateBetterAuthService>[0];

/** Native dependencies substituted by test Layers without replacing ownership. */
export interface ApplicationServicesPlatform {
  readonly load: (
    root: string,
  ) => Effect.Effect<readonly DescriptorAny[], Error | SourceLocationError>;
  readonly auth: typeof activateBetterAuthService;
}
