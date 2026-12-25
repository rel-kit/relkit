/**
 * Gives a test application `app.notifications` (Labs, design D12): a send waits in the test
 * database, `deliver` makes the calls that are due at the test clock's time, and nothing goes over
 * the network.
 */
import { Effect } from "effect";
import type { ProviderRegistry } from "relkit/engine";
import { makeNotificationsTestRun } from "relkit/engine/server-runtime";
import type { PushProvider } from "relkit/notifications/provider";
import { createLocalPushOutbox } from "relkit/providers-local";
import type { TestNotifications } from "./application-notifications.types.js";
import type { TestApplicationArtifacts } from "./application-registry.types.js";
import { isStandIn } from "./provider-stand-ins.js";

export type {
  TestInboxItem,
  TestNotifications,
  TestSentPush,
} from "./application-notifications.types.js";

/** A test application without the notifications service. */
const NONE: TestNotifications = Object.freeze({
  deliver: async () => undefined,
  sent: async () => [],
  inbox: async () => [],
});

/** What `app.notifications` is made from. */
interface TestNotificationsSource {
  readonly artifacts: TestApplicationArtifacts | undefined;
  /** The bound descriptors of the application. */
  readonly descriptors: readonly unknown[];
  /** The started providers, with the test's replacements among them. */
  readonly providers: ProviderRegistry | undefined;
  /** The context of the application, which holds its test databases. */
  readonly context: Readonly<Record<string, unknown>>;
  /** The time of the test clock, in milliseconds. */
  readonly now: () => number;
}

/**
 * Binds the notifications service of the application to one in-memory outbox and the test clock.
 * @param source - The application's descriptors, providers, databases and clock.
 * @returns The application's `notifications` member, which lives in the caller's scope.
 */
export const bindTestNotifications = Effect.fn("Testing.application.notifications")(function* ({
  artifacts,
  descriptors,
  providers,
  context,
  now,
}: TestNotificationsSource) {
  const outbox = createLocalPushOutbox({ now: () => new Date(now()) });
  const entries = pushEntriesOf(artifacts);
  const run = yield* makeNotificationsTestRun({
    descriptors,
    databases: () => ({ database: context["database"], databases: context["databases"] }),
    replaced: replacedEntries(entries, providers),
    outbox,
    appUrls: Object.fromEntries(entries.map((entry) => [entry.profile, appUrlOf(entry)])),
    now,
  });
  if (run === undefined) return NONE;

  return Object.freeze<TestNotifications>({
    ...run,
    sent: async () =>
      (await outbox.sent()).map(({ audience, ...push }) => ({ ...push, to: audience })),
  });
});

/** The push entries of the application, as its configuration names them. */
function pushEntriesOf(artifacts: TestApplicationArtifacts | undefined) {
  return (artifacts?.graph.nodes ?? [])
    .filter((node) => node.kind === "provider")
    .filter(({ capability }) => capability === "push");
}

/** The push entries the test gave a provider of its own, by key. */
function replacedEntries(
  entries: ReturnType<typeof pushEntriesOf>,
  providers: ProviderRegistry | undefined,
): Readonly<Record<string, PushProvider<never>>> {
  const started = entries
    .map(({ profile }) => [profile, providers?.get("push", profile)?.value] as const)
    .filter(([, value]) => value !== undefined && !isStandIn(value));
  return Object.fromEntries(started) as Readonly<Record<string, PushProvider<never>>>;
}

/** The address an entry opens a relative link under, as on a server; undefined without one. */
function appUrlOf({ adapter }: ReturnType<typeof pushEntriesOf>[number]): string | undefined {
  const appUrl: unknown = Reflect.get(adapter.connection, "appUrl");
  return typeof appUrl === "string" ? appUrl : undefined;
}
