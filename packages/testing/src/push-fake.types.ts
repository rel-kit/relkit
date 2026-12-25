/** The shapes of `createTestPushFake` (Labs). */
import type {
  PushChange,
  PushMessage,
  PushProvider,
  PushResult,
  PushTarget,
} from "relkit/notifications/provider";

/**
 * One call the fake got, in the order they came.
 * @example const joined = fake.calls.filter((call: TestPushCall) => call.kind === "join");
 * @experimental Notifications are Labs and can change in any release.
 */
export type TestPushCall = { readonly entry: string } & (
  | {
      /** A push. */
      readonly kind: "send";
      readonly message: PushMessage<unknown>;
      /** A device, a user or an audience. */
      readonly target: PushTarget<unknown>;
    }
  /** A member that joined or left a group, or a user to forget. */
  | PushChange
  | {
      /** A message to stop, by the ID the fake gave it. */
      readonly kind: "cancel";
      readonly id: string;
    }
);

/**
 * What the fake answers: one result for every call, or a function that decides by the call.
 * @example const answer: TestPushAnswer = { status: "gone", reason: "UNREGISTERED" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type TestPushAnswer =
  PushResult | ((call: TestPushCall) => PushResult | Promise<PushResult>);

/**
 * A push provider that records its calls.
 * @example const member = (fake: TestPushFake) => fake.calls.at(0);
 * @experimental Notifications are Labs and can change in any release.
 */
export interface TestPushFake extends Required<
  Pick<PushProvider<unknown, unknown>, "send" | "sync" | "cancel">
> {
  /** Every call since the start or the last `clear`, oldest first. */
  readonly calls: readonly TestPushCall[];
  /** Sets what the calls that follow are answered. `{ status: "accepted" }` until then. A push that
   * is accepted without an ID gets one: `push_1`, `push_2` and so on. */
  readonly answer: (next: TestPushAnswer) => void;
  /** Forgets the calls, and keeps the answer. */
  readonly clear: () => void;
}
