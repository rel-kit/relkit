export const starterPushBehavior = {
  targets: "device",
  addresses: ["token"],
  // A message to a group, and the changes of its members: `sync` in the runtime.
  audiences: { maxBytes: 3_000 },
  groups: true,
  // The fields that say who gets the push. A notification that writes one is refused.
  ownedFields: ["to", "topic"],
} as const satisfies PushBehavior;
