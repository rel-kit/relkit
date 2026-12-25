/** Instances, scopes and appends shared by the realtime conformance cases. */
import type { AppendChannelEvent, RealtimeScope } from "relkit/realtime/provider";
import type { RealtimeConformanceProvider } from "./realtime-conformance.types.js";

/** The limits every case appends with. */
export const LIMITS = {
  maxEventBytes: 65_536,
  maxRetainedBytes: 1_048_576,
  maxPartitions: 100,
  maxConnections: 10,
  maxPresenceMembers: 100,
};

/** The page bounds every case reads with. */
export const READ = { limit: 50, maxEncodedBytes: 65_536 };

/** One provider instance of a case with the scope both instances share. */
export interface Instance {
  readonly provider: RealtimeConformanceProvider;
  readonly scope: RealtimeScope;
  readonly append: (
    payload: unknown,
    receipt?: Pick<AppendChannelEvent, "operationId" | "semanticDigest">,
    overrides?: Partial<Pick<AppendChannelEvent, "retentionMs" | "maxEvents" | "limits">>,
  ) => ReturnType<RealtimeConformanceProvider["append"]>;
}

/** Runs one case body against two instances of a provider on one backend. */
export type Pair = (
  caseId: string,
  body: (reader: Instance, writer: Instance) => Promise<void>,
) => () => Promise<void>;

/**
 * Builds the scope of one case.
 * @param provider - The instance whose epoch the scope carries.
 * @param profile - The case's unique profile.
 * @returns A scope for the channel `orders`, partition `one`.
 */
export async function scopeFor(
  provider: RealtimeConformanceProvider,
  profile: string,
): Promise<RealtimeScope> {
  return {
    applicationId: "relkit-conformance",
    environment: "test",
    profile,
    providerEpoch: await provider.getEpoch(),
    channelId: "orders",
    partition: "one",
    identityScope: "owner",
    sessionEpoch: "session",
    policyEpoch: "policy",
  } as RealtimeScope;
}

/**
 * Binds a provider to a scope.
 * @param provider - Provider under test.
 * @param scope - Scope of the case.
 * @returns The instance a case body uses.
 */
export function instance(provider: RealtimeConformanceProvider, scope: RealtimeScope): Instance {
  return {
    provider,
    scope,
    append: (payload, receipt, overrides) =>
      provider.append({
        ...scope,
        event: "changed",
        payload,
        encodedBytes: 128,
        occurredAt: new Date().toISOString(),
        retentionMs: 300_000,
        maxEvents: 100,
        limits: LIMITS,
        ...overrides,
        ...(receipt === undefined
          ? {}
          : { ...receipt, receiptExpiresAt: new Date(Date.now() + 86_400_000).toISOString() }),
      }),
  };
}

/**
 * Waits for a time; cases that test expiry use it.
 * @param ms - Milliseconds to wait.
 * @returns After the time has passed.
 */
export function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
