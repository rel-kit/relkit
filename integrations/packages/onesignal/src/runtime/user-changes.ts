/** The changes of OneSignal's users: the tag of a group, and the removal of a user. */
import type { PushResult } from "relkit/notifications/provider";
import { MEMBER } from "./group-tag.js";
import {
  API,
  callOneSignal,
  JSON_HEADERS,
  type OneSignalAnswer,
  type OneSignalClient,
  type OneSignalRequest,
} from "./http.js";
import { signIdentity } from "./identity-key.js";
import { outcomeOf } from "./outcome.js";

/** One user in one group, by the group's tag. */
export interface Membership {
  readonly userId: string;
  readonly tag: string;
}

/** The app whose users change, and the keys for it. */
export interface UserAccess {
  readonly appId: string;
  readonly apiKey: string;
  readonly identityKey: CryptoKey | undefined;
  readonly pause: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

/** The changes RelKit asks for. Each rejects once its signal is aborted. */
export interface UserChanges {
  readonly join: (membership: Membership, signal: AbortSignal) => Promise<PushResult>;
  readonly leave: (membership: Membership, signal: AbortSignal) => Promise<PushResult>;
  readonly forget: (userId: string, signal: AbortSignal) => Promise<PushResult>;
}

type UserRequest = Omit<OneSignalRequest, "url" | "headers"> & { readonly path: string };

/** OneSignal takes one change of a user a second:
 * https://documentation.onesignal.com/reference/rate-limits */
const USER_PAUSE_MS = 1_000;

/**
 * Makes the calls about one user.
 * @param client - The `fetch`, the clock and the time limit.
 * @param access - The app and its keys.
 * @returns The changes.
 */
export function userChanges(client: OneSignalClient, access: UserAccess): UserChanges {
  const { appId, apiKey, identityKey } = access;
  const base = `${API}/apps/${encodeURIComponent(appId)}/users`;

  /** OneSignal takes a token of the user while it checks identities, and the app key while it does
   * not. No page says that it takes a token then, so the app key is tried once after a refusal. */
  const call = async (
    userId: string,
    { path, ...rest }: UserRequest,
    signal: AbortSignal,
  ): Promise<OneSignalAnswer | undefined> => {
    const request = { ...rest, url: `${base}${path}` };
    const as = (authorization: string) =>
      callOneSignal(client, { ...request, headers: { ...JSON_HEADERS, authorization } }, signal);
    if (identityKey !== undefined) {
      const { token } = await signIdentity(identityKey, { appId, userId, now: client.now() });
      const answer = await as(`Bearer ${token}`);
      if (answer?.status !== 401 && answer?.status !== 403) return answer;
    }
    return as(`Key ${apiKey}`);
  };
  // https://documentation.onesignal.com/reference/update-user
  const setTag = ({ userId, tag }: Membership, value: string, signal: AbortSignal) =>
    call(userId, { path: pathOf(userId), method: "PATCH", body: tagsBody({}, tag, value) }, signal);

  return {
    /** A user OneSignal does not know is created with the tag and no device. */
    join: async (membership, signal) => {
      const { userId, tag } = membership;
      if (isDots(userId)) return NO_PATH;
      const updated = await setTag(membership, MEMBER, signal);
      if (updated?.status !== 404) return outcomeOf(updated, "join", client.now());

      await access.pause(USER_PAUSE_MS, signal);
      // https://documentation.onesignal.com/reference/create-user
      const body = tagsBody({ identity: { external_id: userId } }, tag, MEMBER);
      const created = await call(userId, { path: "", method: "POST", body }, signal);
      // The user came to be in between, and no page says whether the tag was set.
      if (created?.status === 202 || created?.status === 409) return CREATED_MEANWHILE;
      return outcomeOf(created, "join", client.now());
    },
    /** An empty value removes a tag:
     * https://documentation.onesignal.com/reference/edit-tags-with-external-user-id */
    leave: async (membership, signal) =>
      isDots(membership.userId)
        ? NO_PATH
        : outcomeOf(await setTag(membership, "", signal), "leave", client.now()),
    // https://documentation.onesignal.com/reference/delete-user
    forget: async (userId, signal) => {
      if (isDots(userId)) return NO_PATH;
      const answer = await call(userId, { path: pathOf(userId), method: "DELETE" }, signal);
      return outcomeOf(answer, "forget", client.now());
    },
  };
}

const NO_PATH: PushResult = {
  status: "refused",
  scope: "message",
  reason: "The OneSignal API cannot address a user whose ID is . or ..",
};
const CREATED_MEANWHILE: PushResult = {
  status: "retry",
  reason: "OneSignal had the user by the time it was created",
  retryAfterMs: 2 * USER_PAUSE_MS,
};

/** `fetch` resolves such a part of a path, encoded or not, so the call would reach another resource. */
function isDots(part: string): boolean {
  return part === "." || part === "..";
}

function pathOf(userId: string): string {
  return `/by/external_id/${encodeURIComponent(userId)}`;
}

function tagsBody(user: object, tag: string, value: string): string {
  return JSON.stringify({ ...user, properties: { tags: { [tag]: value } } });
}
