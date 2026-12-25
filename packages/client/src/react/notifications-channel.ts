"use client";
/** Follows the live channel of one user's inbox, whose name is known only once it was read. */

import { useChannel } from "./realtime-hook.js";
import type { UseChannelOptions } from "./realtime-hook.types.js";
import type { ChannelSelector } from "./registry.types.js";
import type { InboxSummary, NotificationCreated } from "./notifications.types.js";

/**
 * Subscribes to the inbox's channel while there is one.
 * @param inbox - The user's summary, or undefined while no inbox is read.
 * @param refresh - Reads the inbox again.
 * @param onCreated - Told of each new notification.
 */
export function useInboxChannel(
  inbox: InboxSummary | undefined,
  refresh: () => Promise<void>,
  onCreated: ((notification: NotificationCreated) => void) | undefined,
): void {
  // The table is the truth and an event only a notice, so every one of them leads to a read. So
  // does catching up, for a row may have come between the first read and the subscription.
  const reread = (): void => void refresh();
  const options = {
    params: { userId: inbox?.userId },
    enabled: typeof inbox?.channel === "string",
    on: {
      created: (notification: NotificationCreated) => {
        reread();
        onCreated?.(notification);
      },
      updated: reread,
    },
    onCaughtUp: reread,
    onGap: reread,
  };
  // The name comes from the server, so the application's registry cannot type it.
  useChannel(
    (inbox?.channel ?? "") as ChannelSelector,
    options as unknown as UseChannelOptions<ChannelSelector>,
  );
}
