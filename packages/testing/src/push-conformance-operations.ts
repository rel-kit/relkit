/** The cases of what a push adapter declares beside `send`. */
import type { PushChange, PushMember } from "relkit/notifications/provider";
import { SKIPPED } from "./conformance.js";
import {
  can,
  delivered,
  expectAccepted,
  expectRetry,
  expectThat,
  firstMember,
  idOf,
  observe,
  pushContext,
  pushMessage,
  USER,
} from "./push-conformance-kit.js";
import type { PushConformanceOptions, ReceivedPushCall } from "./push-conformance.types.js";

type Check = () => Promise<void | typeof SKIPPED>;
type GroupChange = Extract<PushChange, { readonly kind: "join" | "leave" }>;

/** Names a provider may take for one another: they differ in a character, or only near the end. */
const CLOSE_NAMES = [
  "depot-cairo",
  "depot.cairo",
  "depot_cairo",
  "depot~cairo",
  "Depot-cairo",
  `${"d".repeat(99)}1`,
  `${"d".repeat(99)}2`,
];

/** Builds the cases of the optional operations for one adapter. */
export function operationChecks(options: PushConformanceOptions) {
  const { behavior } = options;
  const member = firstMember(options);

  return {
    audience: async () => {
      const { audience } = options;
      if (behavior.audiences === undefined || audience === undefined) return SKIPPED;
      const { received } = await delivered(options, pushMessage(), {
        kind: "audience",
        audience: { provider: audience.value },
      });
      expectThat(
        received.to === audience.to,
        "send changed an audience of the provider's own",
        `the audience as written, ${JSON.stringify(audience.to)}`,
        received.to,
      );
    },
    "group-audience": async () => {
      if (behavior.audiences === undefined || !(await can(options, "groups"))) return SKIPPED;
      const group = "conformance-audience";
      const joined = await groupCall(options, { kind: "join", group, member });
      const { received } = await delivered(options, pushMessage(), {
        kind: "audience",
        audience: { group },
      });
      expectThat(
        received.to === joined.group,
        `send reached the group as ${JSON.stringify(received.to)}`,
        `the name a join uses, ${JSON.stringify(joined.group)}`,
      );
    },
    languages: async () => {
      if (behavior.languages !== true) return SKIPPED;
      const en = { title: "Shipped", body: "It is on its way" };
      const ar = { title: "تم الشحن", body: "الطلب في الطريق" };
      const message = pushMessage({ ...ar, locale: "ar", localized: { en } });
      const { received } = await delivered(options, message, member);
      for (const [locale, text] of Object.entries({ en, ar }))
        expectThat(
          received.localized?.[locale]?.title === text.title &&
            received.localized[locale].body === text.body,
          `send lost the text in ${locale}`,
          "one message with its own text under its locale, and each text of localized",
          received.localized ?? "nothing",
        );
    },
    join: () => changes(options, "join", member),
    leave: () => changes(options, "leave", member),
    "group-names": async () => {
      if (!(await can(options, "groups"))) return SKIPPED;
      const names = new Map<string, string>();
      for (const group of CLOSE_NAMES) {
        const joined = await groupCall(options, { kind: "join", group, member });
        const other = names.get(joined.group);
        expectThat(
          other === undefined,
          `sync gave the groups "${other}" and "${group}" one name at the provider`,
          "a name of its own for each group",
          joined.group,
        );
        names.set(joined.group, group);
      }
    },
    "repeated-change": async () => {
      if (!(await can(options, "groups"))) return SKIPPED;
      const adapter = await options.create();
      options.answer({ kind: "accepted" });
      for (const kind of ["join", "leave"] as const) {
        const change: PushChange = { kind, group: "conformance-repeated", member };
        expectAccepted(await adapter.sync!(change, pushContext()), `sync of a ${kind}`);
        const again = await adapter.sync!(change, pushContext());
        expectThat(
          again?.status === "accepted",
          `sync did not accept a ${kind} made a second time`,
          "a repeated change to be accepted, since RelKit can make a call twice",
          again,
        );
      }
    },
    forget: async () => {
      if (!(await can(options, "forget"))) return SKIPPED;
      const change: PushChange = { kind: "forget", userId: idOf(USER) };
      const { result, calls } = await observe(options, { kind: "accepted" }, (adapter) =>
        adapter.sync!(change, pushContext()),
      );
      expectAccepted(result, "sync of a forget");
      expectThat(
        calls.some((call) => call.kind === "forget" && call.userId === change.userId),
        "sync made no call that removes the user",
        `the provider to remove ${JSON.stringify(change.userId)}`,
        calls,
      );
      await expectRetry(options, "sync of a forget", (adapter) =>
        adapter.sync!(change, pushContext()),
      );
    },
    cancel: async () => {
      if (!(await can(options, "cancel"))) return SKIPPED;
      const { result: sent } = await delivered(options, pushMessage(), member);
      const id = sent.status === "accepted" && sent.id !== undefined ? sent.id : "no-id";
      const { result, calls } = await observe(options, { kind: "accepted" }, (adapter) =>
        adapter.cancel!(id, pushContext()),
      );
      expectAccepted(result, "cancel");
      expectThat(
        calls.some((call) => call.kind === "cancel" && call.id === id),
        "cancel did not stop the message it was given",
        `a cancel call with the ID ${JSON.stringify(id)}`,
        calls,
      );
      await expectRetry(options, "cancel", (adapter) => adapter.cancel!(id, pushContext()));
    },
    identify: async () => {
      if (!(await can(options, "identify"))) return SKIPPED;
      options.answer({ kind: "accepted" });
      const adapter = await options.create();
      const first = await adapter.identify!("conformance-user-1", pushContext());
      const second = await adapter.identify!("conformance-user-2", pushContext());
      const now = options.now?.() ?? Date.now();
      expectThat(
        typeof first?.token === "string" && first.token !== "" && first.token !== second?.token,
        "identify did not sign a token for each user",
        "a token that names the one user it is given",
      );
      expectThat(
        first.expiresAt instanceof Date && first.expiresAt.getTime() > now,
        "identify answered an expiresAt that is not a time to come",
        "the Date at which the provider stops accepting the token",
        first.expiresAt,
      );
    },
  } satisfies Readonly<Record<string, Check>>;
}

async function changes(
  options: PushConformanceOptions,
  kind: GroupChange["kind"],
  member: PushMember,
): Promise<void | typeof SKIPPED> {
  if (!(await can(options, "groups"))) return SKIPPED;
  const change: GroupChange = { kind, group: `conformance-${kind}`, member };
  const call = await groupCall(options, change);
  expectThat(
    call.kind === kind && call.member === idOf(member),
    `sync of a ${kind} made another change`,
    `a ${kind} of ${JSON.stringify(idOf(member))}`,
    call,
  );
  await expectRetry(options, `sync of a ${kind}`, (adapter) =>
    adapter.sync!(change, pushContext()),
  );
}

/** Makes a change of a group that the provider accepts, and returns the call it received. */
async function groupCall(
  options: PushConformanceOptions,
  change: GroupChange,
): Promise<Extract<ReceivedPushCall, { readonly group: string }>> {
  const { result, calls } = await observe(options, { kind: "accepted" }, (adapter) =>
    adapter.sync!(change, pushContext()),
  );
  expectAccepted(result, `sync of a ${change.kind}`);
  const call = calls.find((made) => "group" in made);
  expectThat(
    call !== undefined,
    `sync of a ${change.kind} made no call for the group`,
    "the provider to receive the change",
    calls,
  );
  return call;
}
