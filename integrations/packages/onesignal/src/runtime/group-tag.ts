/** The tag that stands for a group at OneSignal. */

/** OneSignal does not say what the key of a tag may hold, so a key holds what is safe anywhere. */
const PLAIN = /^[A-Za-z0-9_]{1,64}$/u;
/** What a changed key ends in. A name that ends so by itself is changed too, or it could be the key
 * of another group. */
const CHANGED = /_[0-9a-f]{32}$/u;
/** Keys OneSignal keeps for itself: https://documentation.onesignal.com/docs/en/add-user-data-tags */
const RESERVED =
  /^(?:message|notification|subscription|user|template|app|org|dynamic_content|data_feed|journey|custom_data)$/u;
/** 128 bits: a user who chooses a part of a name cannot search for one that has another group's tag. */
const HASH_BYTES = 16;
/** What the 64 characters of a key leave beside `_` and the hash. */
const MAX_READABLE = 31;

/** The value of the tag of a member. */
export const MEMBER = "1";

/**
 * Names the tag of a group. Two groups never share one.
 * @param groupPrefix - The entry's prefix.
 * @param group - The group's name.
 * @returns The key of the tag.
 */
export async function groupTag(groupPrefix: string, group: string): Promise<string> {
  const name = groupPrefix + group;
  if (PLAIN.test(name) && !CHANGED.test(name) && !RESERVED.test(name)) return name;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(name));
  const hash = Array.from(new Uint8Array(digest).slice(0, HASH_BYTES), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${name.replace(/[^A-Za-z0-9_]/gu, "_").slice(0, MAX_READABLE)}_${hash}`;
}
