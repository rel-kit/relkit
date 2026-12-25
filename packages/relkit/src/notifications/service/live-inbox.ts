/**
 * What the service sends on its live channel (design D9). Inside an invocation the events wait for
 * its commit. Elsewhere they leave at once, so a function calls these after its own transaction.
 */
import type { PublicLogger } from "../../functions/types.js";
import type { ChannelClientFor } from "../../realtime/channel-client.types.js";
import { propsOf } from "./context.js";
import type { inbox } from "./inbox.channel.js";

type InboxClient = ChannelClientFor<typeof inbox>;

/** What an inbox shows at once of a new notification. */
export interface CreatedEvent {
  readonly id: string;
  readonly notification: string;
  readonly title: string;
  readonly body: string | null;
  readonly url: string | null;
}

/** The context of a function that lists the channel in its `dependencies`. */
interface LiveContext {
  readonly log: Pick<PublicLogger, "warn">;
}

/**
 * Shows new notifications to the users who are connected.
 * @param context - The function's context.
 * @param events - The user and the notification of each.
 */
export async function sendCreated(
  context: LiveContext,
  events: readonly { readonly userId: string; readonly event: CreatedEvent }[],
): Promise<void> {
  await sendLive(context, (channel) =>
    Promise.all(events.map(({ userId, event }) => channel.trigger({ userId }, "created", event))),
  );
}

/**
 * Tells the user's other pages that rows have changed.
 * @param context - The function's context.
 * @param userId - The user.
 * @param changed - How many rows changed; none sends nothing.
 */
export async function sendUpdated(
  context: LiveContext,
  userId: string,
  changed: number,
): Promise<void> {
  if (changed > 0) await sendLive(context, (channel) => channel.trigger({ userId }, "updated", {}));
}

/** Sends, unless the application turned the channel off. The rows are stored, so a failure is logged. */
async function sendLive(
  context: LiveContext,
  send: (channel: InboxClient) => Promise<unknown>,
): Promise<void> {
  if (!propsOf(context).inbox.live) return;
  const { channels } = context as unknown as {
    readonly channels: { readonly notifications: { readonly inbox: InboxClient } };
  };
  try {
    await send(channels.notifications.inbox);
  } catch (cause) {
    context.log.warn("A live event of the inbox was not sent.", {
      error: cause instanceof Error ? cause.name : "unknown",
    });
  }
}
