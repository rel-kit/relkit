"use client";
/** Follows the live channel of one user's inbox, whose name is known only once it was read. */

import { useEffect, useLayoutEffect, useRef } from "react";
import { useRelkitClient } from "./context.js";
import type { InboxSummary, NotificationCreated } from "./notifications.types.js";

/**
 * Subscribes to the inbox's channel while there is one.
 * @param inbox - The user's summary, or undefined while no inbox is read.
 * @param refresh - Reads the inbox again and tells whether it was read.
 * @param onCreated - Told of each new notification.
 */
export function useInboxChannel(
  inbox: InboxSummary | undefined,
  refresh: () => Promise<boolean>,
  onCreated: ((notification: NotificationCreated) => void) | undefined,
): void {
  const { realtime, status, identityKey } = useRelkitClient();
  const callbacks = useRef({ refresh, onCreated });
  useLayoutEffect(() => {
    callbacks.current = { refresh, onCreated };
  }, [refresh, onCreated]);
  const channel = inbox?.channel ?? undefined;
  const userId = inbox?.userId;
  const enabled = status === "ready" && identityKey !== null;

  useEffect(() => {
    if (!enabled || channel === undefined) return;
    // The server repeats `caught-up` while the channel is quiet. One good read for each connection
    // is enough; one that failed is made up for at the next frame.
    let isCurrent = false;
    // The table is the truth and an event only a notice, so every one of them leads to a read. So
    // does catching up, for a row may have come between the first read and the subscription.
    const reread = async (): Promise<void> => {
      isCurrent = true;
      if (!(await callbacks.current.refresh())) isCurrent = false;
    };
    return realtime.subscribe(
      channel,
      { userId },
      (frame) => {
        if (frame.kind === "presence" || (frame.kind === "caught-up" && isCurrent)) return;
        void reread();
        // The subscription drops what a listener throws; an error of the application must be seen.
        if (frame.kind === "event" && frame.event === "created")
          queueMicrotask(() => callbacks.current.onCreated?.(frame.payload as NotificationCreated));
      },
      (connection) => {
        if (connection !== "connected") isCurrent = false;
      },
    );
  }, [realtime, enabled, identityKey, channel, userId]);
}
