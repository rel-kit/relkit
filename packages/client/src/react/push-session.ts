/** Works out who is signed in on this page, from the application, the server and the other tabs. */
import type { ClientIdentityDocument } from "relkit/contracts";
import type { PushStore } from "./push-record.js";

/** Calls one route of the notifications service. */
export type PushCall = (route: string, input: object) => Promise<unknown>;

/** The page's session as the client provider knows it. */
export interface PushSession {
  readonly identityKey: string | null | undefined;
  readonly identity: ClientIdentityDocument | undefined;
  readonly status: "loading" | "ready" | "application-updated" | "error";
  readonly call: PushCall;
}

/** The sessions of one page, one after another. */
export class PushSessions {
  readonly #store: PushStore;
  #current: PushSession | undefined;
  /** A document older than the last change of user, until the new one is there. */
  #outdated: ClientIdentityDocument | undefined;
  #hadUser = false;
  #hasLeft = false;
  /** Whom another tab signed in while this page still shows an earlier session. */
  #newcomer: string | undefined;

  /**
   * Starts without a session.
   * @param store - Remembers whose pushes this browser gets.
   */
  constructor(store: PushStore) {
    this.#store = store;
  }

  /** The page's session, or undefined before the first one. */
  get current(): PushSession | undefined {
    return this.#current;
  }

  /**
   * Takes the page's session.
   * @param session - The session as the provider knows it now.
   * @returns Whether the application names another user than before.
   */
  change(session: PushSession): boolean {
    const before = this.#current;
    const isOther = before !== undefined && before.identityKey !== session.identityKey;
    if (isOther) {
      this.#outdated = session.identity;
      this.#hasLeft ||= typeof before.identityKey === "string";
    }
    this.#hadUser ||= typeof session.identityKey === "string";
    this.#current = session;
    const user = this.user();
    if (user !== undefined) this.#hasLeft = false;
    if (user !== undefined && user === this.#store.read().holder) this.#newcomer = undefined;
    return isOther;
  }

  /**
   * Reads what another tab wrote. A user it signed in is newer than what this page knows.
   * @returns Whether another tab wrote anything since.
   */
  follow(): boolean {
    const user = this.user();
    const change = this.#store.follow();
    if (change === undefined) return false;
    const { holder } = change.now;
    if (holder !== undefined && holder !== change.before.holder && holder !== user) {
      this.#newcomer = holder;
      this.#outdated = this.#current?.identity;
    }
    return true;
  }

  /**
   * Reads who is signed in. Only the application, after it named a user, or an answer of the server
   * says that nobody is: an application may pass null or no key while its session loads, and a
   * request that failed says nothing.
   * @returns The server's digest of the user, null for nobody, or undefined while it is not known.
   */
  user(): string | null | undefined {
    if (this.#current === undefined) return undefined;
    const { identityKey, identity, status } = this.#current;
    if (identityKey === null && this.#hadUser && !this.#isNewcomers()) return null;
    if (identity === undefined || status === "error" || this.isOutdated()) return undefined;
    if (typeof identityKey !== "string" && identity.signedIn === false) return null;
    if (identityKey === null)
      return identity.identityScope === this.#store.read().holder ? undefined : null;
    if (status !== "ready" || (identityKey === undefined && identity.signedIn === undefined))
      return undefined;
    return identity.identityScope;
  }

  /** Tells whether a user this page named is gone, although the next one is not known yet. */
  hasLeft(): boolean {
    return this.#hasLeft && !this.#isNewcomers();
  }

  /** Tells whether the server refuses every call, since the page has no document of its session. */
  isOutdated(): boolean {
    if (this.#current === undefined) return false;
    const { identity, status } = this.#current;
    return status !== "error" && (identity === undefined || identity === this.#outdated);
  }

  /** Tells whether the server was asked who is signed in and did not say it. */
  isUnanswered(): boolean {
    if (this.#current === undefined || this.user() !== undefined) return false;
    const { identityKey, identity, status } = this.#current;
    if (status === "error") return true;
    return status === "ready" && identityKey === undefined && identity?.signedIn === undefined;
  }

  #isNewcomers(): boolean {
    return this.#newcomer !== undefined && this.#store.read().holder === this.#newcomer;
  }
}
