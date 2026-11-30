/**
 * The application API of realtime: channel declarations, the confirmation of a publication and the
 * presence snapshot. Provider authors import `relkit/realtime/provider`; RelKit's own hosts install
 * the dispatcher through `relkit/host`.
 */
export { defineChannel } from "./channel.js";
export type {
  ChannelClientPolicy,
  ChannelDescriptor,
  ChannelGuard,
  ChannelPresence,
  ChannelReplay,
  DefineChannelOptions,
  MemberPresenceDescriptor,
} from "./channel.types.js";
export type { ChannelTriggerOptions } from "./dispatch.types.js";
export type {
  ChannelCheckpoint,
  CountPresence,
  MemberPresence,
  PresenceMember,
  PresenceSnapshot,
  TriggerReceipt,
} from "./types.js";
export { ChannelValidationError } from "./realtime-errors.js";
export { createOperationId } from "./operation-ids.js";
