export const PROVIDER_CAPABILITIES = [
  "bucket",
  "cache",
  "job",
  "event",
  "model",
  "realtime",
  "agent-state",
  "email",
] as const;

export type * from "./provider-nodes.types.js";
