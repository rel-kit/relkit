/** What the cases of the push suite share: a message, the receivers and one observed call. */
import type {
  DeviceAddress,
  PushBehavior,
  PushContext,
  PushMember,
  PushMessage,
  PushProvider,
  PushResult,
  PushTarget,
} from "relkit/notifications/provider";
import type {
  PushConformanceOptions,
  PushProviderAnswer,
  PushProviderGap,
  ReceivedPush,
  ReceivedPushCall,
} from "./push-conformance.types.js";

/** The receivers of the suite, one of each kind. */
export const TOKEN: PushMember = member({ kind: "token", token: "conformance-token-1" });
export const FID: PushMember = member({ kind: "fid", fid: "conformance-fid-1" });
export const USER: PushMember = { kind: "user", userId: "conformance-user-1" };

/** What the adapter can declare, by what the suite does with it, and the operation it needs. */
const ABILITIES = {
  groups: { operation: "sync", declared: ({ groups }: PushBehavior) => groups === true },
  forget: { operation: "sync", declared: ({ forget }: PushBehavior) => forget === true },
  cancel: { operation: "cancel", declared: ({ cancel }: PushBehavior) => cancel === true },
  identify: { operation: "identify", declared: ({ identity }: PushBehavior) => identity === true },
} as const;

/** An ability that needs an operation beside `send`. */
export type PushAbility = keyof typeof ABILITIES;

/** Fails the case, saying what the adapter did and what the contract asks. */
export function expectThat(
  holds: boolean,
  did: string,
  asks: string,
  actual?: unknown,
): asserts holds {
  if (holds) return;
  const shown = actual === undefined ? "" : `: ${JSON.stringify(actual)}`;
  throw new Error(`${did}${shown}. The contract asks ${asks}.`);
}

/** The context of one call. */
export function pushContext(overrides: Partial<PushContext> = {}): PushContext {
  return {
    signal: new AbortController().signal,
    entry: "default",
    idempotencyKey: "conformance-delivery-1",
    ...overrides,
  };
}

/** A message with every field RelKit can set, but the other languages. */
export function pushMessage(
  overrides: Partial<PushMessage<unknown>> = {},
): PushMessage<unknown> & { readonly body: string } {
  return {
    id: "conformance-delivery-1",
    title: "Parcel 27 left é ✓",
    body: "It arrives before noon",
    url: "https://shop.example/orders/27?tab=map",
    imageUrl: "https://shop.example/parcel.png",
    data: { orderId: "ord_conformance" },
    notification: "orders.shipped",
    urgency: "active",
    collapseKey: "order-27",
    ttlSeconds: 3_600,
    ...overrides,
  } as PushMessage<unknown> & { readonly body: string };
}

/** The first kind of receiver the adapter declares. */
export function firstMember({ behavior }: PushConformanceOptions): PushMember {
  if (behavior.targets === "user") return USER;
  return behavior.addresses[0] === "fid" ? FID : TOKEN;
}

/** The address or the ID of a receiver. */
export function idOf(receiver: PushMember): string {
  if (receiver.kind === "user") return receiver.userId;
  const { address } = receiver;
  return address.kind === "token" ? address.token : address.fid;
}

/** Whether the adapter declares an ability and has its operation. A declared operation that is
 * missing is what `declared-matches-implemented` reports, once. */
export async function can(options: PushConformanceOptions, ability: PushAbility): Promise<boolean> {
  const { operation, declared } = ABILITIES[ability];
  if (!declared(options.behavior)) return false;
  const adapter = await options.create();
  return adapter[operation] !== undefined;
}

/** Whether the provider has no place or no answer for something. */
export function lacks(options: PushConformanceOptions, gap: PushProviderGap): boolean {
  return options.lacks?.includes(gap) === true;
}

/** What one operation answered, and the calls that reached the provider meanwhile. */
export interface Observed<Answer> {
  readonly result: Answer;
  readonly calls: readonly ReceivedPushCall[];
}

/** Runs one operation of a fresh adapter while the provider answers as given. */
export async function observe<Answer>(
  options: PushConformanceOptions,
  answer: PushProviderAnswer,
  work: (adapter: PushProvider<unknown, unknown>) => Promise<Answer>,
): Promise<Observed<Answer>> {
  options.answer(answer);
  const before = (await options.received()).length;
  const result = await work(await options.create());
  const calls = (await options.received()).slice(before);
  return { result, calls };
}

/** Sends one message that the provider accepts, and returns what it received. */
export async function delivered(
  options: PushConformanceOptions,
  message: PushMessage<unknown>,
  target: PushTarget<unknown>,
  context: PushContext = pushContext(),
): Promise<{ readonly result: PushResult; readonly received: ReceivedPush }> {
  const { result, calls } = await observe(options, { kind: "accepted" }, (adapter) =>
    adapter.send(message, target, context),
  );
  expectAccepted(result, "send");

  const [received] = calls;
  expectThat(
    calls.length === 1 && received?.kind === "send",
    "send made other calls than one message",
    "one call to the provider for one target",
    calls,
  );
  return { result, received };
}

/** Fails the case unless the operation answered `accepted`. */
export function expectAccepted(result: PushResult, operation: string): void {
  expectThat(
    result?.status === "accepted",
    `${operation} did not report a call the provider took as accepted`,
    '{ status: "accepted" }',
    result,
  );
}

/** Fails the case unless a busy provider makes the operation answer `retry`. */
export async function expectRetry(
  options: PushConformanceOptions,
  operation: string,
  work: (adapter: PushProvider<unknown, unknown>) => Promise<PushResult>,
): Promise<void> {
  const retryAfterMs = 120_000;
  const { result } = await observe(options, { kind: "busy", retryAfterMs }, work);
  expectThat(
    result?.status === "retry",
    `${operation} did not report a busy provider as retry`,
    '{ status: "retry", reason }, so that RelKit calls again',
    result,
  );
  expectThat(
    lacks(options, "retryAfter") || (result.retryAfterMs ?? 0) >= retryAfterMs,
    `${operation} left out how long the provider asked to wait`,
    `a retryAfterMs of at least ${retryAfterMs}`,
    result,
  );
}

function member(address: DeviceAddress): PushMember {
  return { kind: "device", address, platform: "web" };
}
