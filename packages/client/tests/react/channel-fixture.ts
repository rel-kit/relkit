import { act } from "react";
import { vi } from "vitest";
import { RealtimeManager } from "../../src/react/realtime-manager.js";
import type { RealtimeFrame, RealtimeStatus } from "../../src/react/realtime-manager.types.js";

/** One subscription a hook opened. */
export interface FixtureSubscription {
  readonly channel: string;
  readonly params: unknown;
  closed: boolean;
  /** Delivers a frame, also after the subscription closed. */
  readonly frame: (frame: RealtimeFrame) => Promise<void>;
  readonly status: (status: RealtimeStatus) => Promise<void>;
}

/**
 * Replaces the realtime connection, so a test decides when frames arrive.
 * @returns Every subscription in the order it opened.
 */
export function channels(): FixtureSubscription[] {
  const opened: FixtureSubscription[] = [];
  vi.spyOn(RealtimeManager.prototype, "subscribe").mockImplementation(
    (channel, params, listener, statusListener) => {
      const subscription: FixtureSubscription = {
        channel,
        params,
        closed: false,
        frame: (frame) => act(async () => listener(frame)),
        status: (status) => act(async () => statusListener?.(status)),
      };
      opened.push(subscription);
      return () => {
        subscription.closed = true;
      };
    },
  );
  return opened;
}
