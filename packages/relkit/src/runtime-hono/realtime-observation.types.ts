import type { PresenceSnapshot } from "../realtime/internal.js";
import type { ChannelCheckpoint } from "../realtime/internal.js";

/** Public channel frames retain the existing replay, event and presence protocol. */
export type RealtimeFrame =
  | { readonly kind: "gap"; readonly reason: string; readonly checkpoint: ChannelCheckpoint }
  | {
      readonly kind: "event";
      readonly event: string;
      readonly payload: unknown;
      readonly checkpoint: ChannelCheckpoint;
    }
  | { readonly kind: "presence"; readonly presence: PresenceSnapshot }
  | { readonly kind: "caught-up"; readonly checkpoint: ChannelCheckpoint };
