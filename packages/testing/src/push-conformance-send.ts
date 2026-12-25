/** The cases of `send`, which every push adapter has. */
import type { PushContext, PushMember, PushResult } from "relkit/notifications/provider";
import { SKIPPED } from "./conformance.js";
import {
  delivered,
  expectRetry,
  expectThat,
  FID,
  firstMember,
  idOf,
  lacks,
  observe,
  pushContext,
  pushMessage,
  TOKEN,
  USER,
} from "./push-conformance-kit.js";
import type {
  PushConformanceOptions,
  PushProviderGap,
  ReceivedPush,
} from "./push-conformance.types.js";

type Check = () => Promise<void | typeof SKIPPED>;

/** The gap that explains why a field did not arrive. */
const FIELDS = [
  ["title"],
  ["body"],
  ["url", "url"],
  ["imageUrl", "imageUrl"],
  ["data", "data"],
  ["collapseKey", "collapseKey"],
  ["ttlSeconds", "ttl"],
] as const satisfies readonly (readonly [keyof ReceivedPush, PushProviderGap?])[];

/** Builds the cases of `send` for one adapter. */
export function sendChecks(options: PushConformanceOptions) {
  const { behavior } = options;
  const member = firstMember(options);
  const takes = (kind: "token" | "fid") =>
    behavior.targets === "device" && behavior.addresses.includes(kind);

  return {
    message: async () => {
      const sent = pushMessage();
      const { received } = await delivered(options, sent, member);
      for (const [field, gap] of FIELDS) {
        if (gap !== undefined && lacks(options, gap)) continue;
        expectThat(
          JSON.stringify(received[field]) === JSON.stringify(sent[field]),
          `send did not deliver ${field} as given`,
          `the provider to receive ${JSON.stringify(sent[field])}`,
          received[field] ?? "nothing",
        );
      }
    },
    "title-alone": async () => {
      const {
        body: _body,
        url: _url,
        imageUrl: _image,
        collapseKey: _key,
        ...rest
      } = pushMessage();
      const { received } = await delivered(options, { ...rest, data: {} }, member);
      for (const field of ["body", "url", "imageUrl", "collapseKey"] as const)
        expectThat(
          received[field] === undefined,
          `send made up a ${field} for a message that has none`,
          "a field the message leaves out to stay out of the request",
          received[field],
        );
    },
    "device-token": async () => (takes("token") ? reaches(options, TOKEN) : SKIPPED),
    "device-fid": async () => (takes("fid") ? reaches(options, FID) : SKIPPED),
    user: async () => (behavior.targets === "user" ? reaches(options, USER) : SKIPPED),
    "message-id": async () => {
      const { result, received } = await delivered(options, pushMessage(), member);
      if (received.id === undefined && behavior.cancel !== true) return SKIPPED;
      expectThat(
        result.status === "accepted" && result.id !== undefined && result.id === received.id,
        "send did not return the ID the provider gave the message",
        `the id ${JSON.stringify(received.id)}, which cancel is called with`,
        result,
      );
    },
    gone: async () => {
      if (lacks(options, "gone")) return SKIPPED;
      const { result } = await observe(options, { kind: "gone" }, (adapter) =>
        adapter.send(pushMessage(), member, pushContext()),
      );
      expectThat(
        result?.status === "gone",
        "send did not report a dead address as gone",
        '{ status: "gone", reason }, so that RelKit removes the device',
        result,
      );
      expectReason(result);
    },
    busy: () =>
      expectRetry(options, "send", (adapter) => adapter.send(pushMessage(), member, pushContext())),
    "message-refused": () => refuses(options, "message"),
    "connection-refused": () => refuses(options, "connection"),
    unreachable: async () => {
      const work = observe(options, { kind: "unreachable" }, (adapter) =>
        adapter.send(pushMessage(), member, pushContext()),
      );
      const outcome = await work.then(
        ({ result }) => result.status,
        () => "threw" as const,
      );
      expectThat(
        outcome === "threw" || outcome === "retry",
        "send took a call without an answer for a final one",
        '{ status: "retry", reason } or a thrown error, after which RelKit calls again',
        outcome,
      );
    },
    "idempotency-key": async () => {
      if (lacks(options, "idempotencyKey")) return SKIPPED;
      const context: PushContext = pushContext({ idempotencyKey: "conformance-attempts" });
      for (const attempt of ["first", "second"]) {
        const { received } = await delivered(options, pushMessage(), member, context);
        expectThat(
          received.idempotencyKey === context.idempotencyKey,
          `the ${attempt} attempt did not carry the idempotency key of the context`,
          "the same key on every attempt of one delivery",
          received.idempotencyKey ?? "nothing",
        );
      }
    },
  } satisfies Readonly<Record<string, Check>>;
}

async function reaches(options: PushConformanceOptions, member: PushMember): Promise<void> {
  const { received } = await delivered(options, pushMessage(), member);
  expectThat(
    received.to === idOf(member),
    "send reached another receiver than its target",
    `the receiver ${JSON.stringify(idOf(member))}`,
    received.to,
  );
}

async function refuses(
  options: PushConformanceOptions,
  scope: "message" | "connection",
): Promise<void> {
  const { result } = await observe(options, { kind: `${scope}Refused` }, (adapter) =>
    adapter.send(pushMessage(), firstMember(options), pushContext()),
  );
  const asked = `{ status: "refused", scope: "${scope}", reason }`;
  expectThat(
    result?.status === "refused" && result.scope === scope,
    scope === "message"
      ? "send did not report a bad message as refused for the message"
      : "send did not report refused credentials as refused for the connection",
    scope === "message" ? asked : `${asked}, so that the pushes wait and no device is removed`,
    result,
  );
  expectReason(result);
}

/** The owner reads the reason, so an empty one says nothing about what failed. */
function expectReason(result: Exclude<PushResult, { readonly status: "accepted" }>): void {
  expectThat(
    typeof result.reason === "string" && result.reason.trim() !== "",
    `send answered ${result.status} without a reason`,
    "a short text that says why",
    result,
  );
}
