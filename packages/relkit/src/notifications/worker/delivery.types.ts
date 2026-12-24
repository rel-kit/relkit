/** The shapes the parts of the notifications worker hand to each other (Labs, design D8). */
import type { ConfiguredPushEntry } from "../configured-push.js";
import type {
  PushChange,
  PushContext,
  PushMessage,
  PushResult,
  PushTarget,
} from "../provider.types.js";
import type { ServiceTables } from "../service/context.js";
import type { SyncCall } from "../service/group-calls.js";
import type { StoredPushMessage } from "../service/push-message.js";

type RowsOf<Table extends keyof ServiceTables> = ServiceTables[Table] extends {
  readonly findOneOrFail: (...args: never[]) => Promise<infer Row>;
}
  ? Row
  : never;

/** One waiting call, as the table holds it. */
export type DeliveryRow = RowsOf<"deliveries">;

/** A delivery this worker holds the lease of. */
export interface ClaimedDelivery extends DeliveryRow {
  /** Made for this claim alone: a second claim by the same process is another owner. */
  readonly leaseOwner: string;
  readonly leaseUntil: Date;
}

/** A push as it leaves: its text, and who gets it. */
export interface OutgoingPush {
  readonly message: PushMessage<NonNullable<StoredPushMessage["provider"]>>;
  /** The receiver; undefined for a user without a device, which only the local outbox takes. */
  readonly target: PushTarget<unknown> | undefined;
  /** The user; empty for a broadcast. */
  readonly userId: string;
  readonly deviceId: string | null;
}

/** One entry the worker sends through, or the local outbox in its place. */
export interface PushConnection {
  /** The entry's key, which a delivery names as its `connection`. */
  readonly key: string;
  /** The entry; undefined for pushes stored in development without one. */
  readonly entry: ConfiguredPushEntry | undefined;
  /** The address a relative `url` of a message is opened under. */
  readonly appUrl: string | undefined;
  /** Whether pushes stay on this machine, under `relkit dev`. */
  readonly outbox: boolean;
  /** Makes the call. It may throw, or answer what the contract does not allow. */
  readonly deliver: (push: OutgoingPush, context: PushContext) => Promise<PushResult>;
  /** Carries a change of a group or of a user, for an adapter that declares `groups` or `forget`. */
  readonly sync: (change: PushChange, context: PushContext) => Promise<PushResult>;
  /** Stops a message by the provider's ID, for an adapter that declares `cancel`. */
  readonly cancel: (id: string, context: PushContext) => Promise<PushResult>;
}

/** One call, ready to be made. */
export interface ProviderCall {
  readonly make: (context: PushContext) => Promise<PushResult>;
  /** What the call holds of a user, which the provider's reason may quote. */
  readonly privateValues: readonly string[];
  /** The notification of a push. */
  readonly notification?: string;
  /** The group of a `join` or a `leave`. */
  readonly group?: string;
  /** The device that goes when the provider says that its address no longer exists. */
  readonly device?: { readonly id: string; readonly addressHash: string };
}

/** What is done with a claimed delivery: the call, or how it ends or goes on without one. */
export type PreparedDelivery =
  | { readonly kind: "call"; readonly call: ProviderCall }
  | { readonly kind: "end"; readonly change: DeliveryChange }
  /** The calls that take its place. */
  | { readonly kind: "expand"; readonly calls: readonly SyncCall[] };

/** What a finished or postponed delivery is written as. */
export type DeliveryChange =
  | {
      readonly state: "sent" | "skipped" | "expired" | "failed";
      readonly providerId: string | null;
      readonly lastError: string | null;
    }
  | {
      readonly state: "pending";
      readonly attempts: number;
      readonly nextAt: Date;
      readonly lastError: string | null;
    };
