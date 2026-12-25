/** Owns this browser's pushes with one adapter, for every component that shows them. */
import type { PushClient, ReceivedPush } from "relkit/notifications/provider";
import { canPush, followBrowser, pushPermission } from "./push-browser.js";
import { deviceTarget } from "./push-device.js";
import { pushStore } from "./push-record.js";
import { PushSessions, type PushSession } from "./push-session.js";
import type { PushTarget } from "./push-target.types.js";
import type { UsePushResult } from "./push.types.js";
import { userTarget } from "./push-user.js";
import { RelkitWriteError } from "./write-error.js";

/** What a component shows, and the session it holds for. */
export interface PushState {
  readonly identityKey: string | null | undefined;
  readonly identityScope: string | undefined;
  readonly permission: UsePushResult<unknown>["permission"];
  readonly enabled: boolean;
  readonly error: unknown;
}

/** The state before a page runs in a browser. */
export const noPush: PushState = {
  identityKey: undefined,
  identityScope: undefined,
  permission: "unsupported",
  enabled: false,
  error: null,
};

/** One adapter's pushes in this browser. */
export class PushController {
  readonly #store;
  readonly #sessions: PushSessions;
  readonly #target: PushTarget;
  readonly #supported: boolean;
  readonly #listeners = new Set<() => void>();
  readonly #readers = new Set<(push: ReceivedPush) => void>();
  #last = Promise.resolve();
  #enabling: Promise<void> | undefined;
  #error: unknown = null;
  #unfollow: (() => void) | undefined;
  #state: PushState;

  /**
   * Starts without a session and asks nothing.
   * @param name - Names the service and the adapter in the browser's storage.
   * @param adapter - The adapter's browser half.
   */
  constructor(name: string, adapter: PushClient) {
    this.#store = pushStore(name);
    this.#sessions = new PushSessions(this.#store);
    this.#supported = canPush() && adapter.isSupported();
    const host = {
      store: this.#store,
      session: () => this.#sessions.current!.call,
      user: () => this.#sessions.user(),
      hasLeft: () => this.#sessions.hasLeft(),
      settle: () => this.#settle(),
      fail: (error: unknown) => this.#fail(error),
      received: (push: ReceivedPush) => this.#received(push),
    };
    this.#target =
      adapter.targets === "device" ? deviceTarget(adapter, host) : userTarget(adapter, host);
    this.#state = { ...noPush, permission: this.#permission() };
  }

  readonly state = (): PushState => this.#state;

  /** Tells a component about each change, and follows the browser while one listens. */
  readonly listen = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    if (this.#supported) this.#unfollow ??= followBrowser(this.#events);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size > 0) return;
      // The next user's page may start another client, which knows only what is stored.
      this.#store.restore();
      this.#unfollow?.();
      this.#unfollow = undefined;
    };
  };

  /** Hands each push that arrives to one component. */
  readonly read = (reader: (push: ReceivedPush) => void): (() => void) => {
    this.#readers.add(reader);
    return () => void this.#readers.delete(reader);
  };

  /** Takes the page's current session and brings the browser in line with it. */
  readonly connect = (session: PushSession): void => {
    if (this.#sessions.change(session)) this.#error = null;
    this.#publish();
    void this.#settle();
  };

  readonly enable = (): Promise<void> => {
    if (!this.#supported) return Promise.resolve();
    this.#enabling ??= this.#enable().finally(() => {
      this.#enabling = undefined;
    });
    return this.#enabling;
  };

  readonly disable = async (): Promise<void> => {
    if (!this.#supported) return;
    await this.#enabling;
    this.#store.write({ on: false });
    this.#publish();
    await this.#run(this.#target.turnOff);
  };

  async #enable(): Promise<void> {
    if (this.#sessions.user() === null) {
      this.#fail(new RelkitWriteError("not-sent", "Sign in before you turn pushes on."));
      return;
    }
    try {
      if (!(await this.#target.ask()) || this.#permission() !== "granted") return;
      this.#store.write({ on: true });
      await this.#settle();
    } catch (error) {
      this.#fail(error);
    } finally {
      this.#publish();
    }
  }

  #settle(): Promise<void> {
    if (!this.#supported) return Promise.resolve();
    return this.#run(async () => {
      this.#sessions.follow();
      await this.#target.settle();
    });
  }

  /** Runs one operation after those before it, so that a sign-out never overtakes a registration. */
  #run(operation: () => Promise<void>): Promise<void> {
    this.#last = this.#last.then(async () => {
      const before = this.#sessions.current?.identity;
      const shown = this.#error;
      try {
        await operation();
        this.#store.assertStored();
        // A provider's script may have reported a failure of its own meanwhile.
        if (this.#error === shown) this.#error = this.#unanswered();
      } catch (error) {
        // A session that changed meanwhile has the next operation waiting already.
        if (before === this.#sessions.current?.identity) this.#fail(error);
      }
      this.#publish();
    });
    return this.#last;
  }

  /** Before the new session is known the server refuses every call, which says nothing. */
  #fail(error: unknown): void {
    if (this.#sessions.isOutdated()) return;
    this.#error = error;
    this.#publish();
  }

  /** Pushes of an earlier user may still come while nobody says who is signed in now. */
  #unanswered(): RelkitWriteError | null {
    const { on = false, holder, late } = this.#store.read();
    const isUnused = !on && holder === undefined && late === undefined;
    if (!this.#sessions.isUnanswered() || isUnused) return null;
    return new RelkitWriteError(
      "not-sent",
      "The server did not say who is signed in, so this browser's pushes stay as they were.",
    );
  }

  #permission(): PushState["permission"] {
    return this.#supported ? pushPermission() : "unsupported";
  }

  #publish(): void {
    const permission = this.#permission();
    const user = this.#sessions.user();
    const { on = false, holder, confirmed = false } = this.#supported ? this.#store.read() : {};
    const isHeld = typeof user === "string" && holder === user;
    const next: PushState = {
      identityKey: this.#sessions.current?.identityKey,
      identityScope: this.#sessions.current?.identity?.identityScope,
      permission,
      enabled: on && confirmed && isHeld && permission === "granted",
      error: this.#error,
    };
    const known = this.#state;
    this.#state = next;
    if (Object.entries(next).some(([name, value]) => known[name as keyof PushState] !== value))
      for (const listener of this.#listeners) listener();
  }

  #received(push: ReceivedPush): void {
    if (this.#state.enabled) for (const reader of this.#readers) reader(push);
  }

  readonly #events = {
    online: () => void this.#settle(),
    // A sign-out that clears the storage and then loads a page leaves nobody else who remembers.
    pagehide: () => {
      this.#target.keep();
      this.#store.restore();
    },
    storage: () => void this.#follow(),
    // The user may have changed the permission in the browser's settings.
    visibilitychange: () => {
      if (this.#permission() !== this.#state.permission) void this.#settle();
    },
  };

  /** Shows what another tab changed. Only a registration it confirmed is followed by one here: a tab
   * that registered anew what another took back would do so for a user who has signed out. */
  #follow(): void {
    if (!this.#sessions.follow()) return;
    this.#target.keep();
    const { holder, confirmed = false, late } = this.#store.read();
    const user = this.#sessions.user();
    const isRegistered = holder === user && (confirmed || late === "returned");
    if (user === undefined) this.#publish();
    else if (user === null ? late !== "pending" : isRegistered) void this.#settle();
    else {
      this.#publish();
      this.#last = this.#last.then(() => {
        this.#target.forget();
        // What failed here was about the registration that the other tab ended.
        if (this.#store.read().late === undefined) this.#error = this.#unanswered();
        this.#publish();
      });
    }
  }
}
