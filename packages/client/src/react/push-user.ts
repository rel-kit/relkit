/** Signs this browser in to a provider that holds the devices. */
import type { PushClientIdentity, UserPushClient } from "relkit/notifications/provider";
import { pushClaim } from "./push-claim.js";
import { providerStep, RelkitPushError } from "./push-error.js";
import type { PushHost, PushTarget } from "./push-target.types.js";

/**
 * Builds the target of an adapter whose provider knows users.
 * @param adapter - The adapter's browser half.
 * @param host - The controller that owns the target.
 * @returns The target.
 */
export function userTarget(adapter: UserPushClient, host: PushHost): PushTarget {
  const { store } = host;
  const { connection } = adapter;
  const input = { adapter: adapter.adapter, ...(connection === undefined ? {} : { connection }) };
  const claim = pushClaim(store);
  let signedIn: string | undefined;
  /** Whom this page's script knows, also after another tab signed them out. */
  let inScript: string | undefined;
  /** The sign-out on its way, and whose it is when that is known. */
  let leaving: { readonly holder: string | undefined } | undefined;

  const settle = async (): Promise<void> => {
    const user = host.user();
    if (user === undefined && !host.hasLeft()) return;
    const { holder, confirmed = false, late } = store.read();
    const known = holder ?? inScript;
    const isKnown = known !== undefined && known !== user;
    // A late call for a user nobody remembers: the next sign-in replaces it, or a sign-out ends it.
    const isLeftover = known === undefined && late !== undefined && typeof user !== "string";
    // Another tab signed the browser out late. A script skips the sign-in of a user it still knows.
    const isOutdated = late === "returned" && known !== undefined && inScript === user;
    if (isKnown || isLeftover || isOutdated) signOut(known);
    if (holder !== user || !confirmed || late !== undefined) signedIn = undefined;
    if (typeof user === "string" && signedIn !== user) await signIn(user);
  };

  /** The provider's script keeps a sign-out it could not send, so nothing here waits for it. */
  const signOut = (holder: string | undefined): void => {
    signedIn = undefined;
    inScript = undefined;
    if (leaving !== undefined && leaving.holder === holder) return;
    const own = { holder };
    leaving = own;
    if (store.read().holder === holder) store.write({ confirmed: false });
    providerStep(() => adapter.signOut())
      .then(() => {
        const record = store.read();
        // The same user may be back, here or in another tab.
        const isSame = record.holder === undefined || record.holder === holder;
        if (leaving === own && isSame && record.confirmed !== true)
          store.write({ holder: undefined, late: undefined });
      }, host.fail)
      .finally(() => {
        if (leaving === own) leaving = undefined;
      });
  };

  const signIn = async (user: string): Promise<void> => {
    leaving = undefined;
    claim.start(user);
    const call = host.session();
    inScript = user;
    const identify = async () => {
      const identity = (await call("getPushIdentity", input)) as PushClientIdentity;
      if (claim.state(user) !== "held") throw new Error("Another tab signed the user out.");
      return identity;
    };
    const [attempt] = await Promise.allSettled([
      providerStep((ask) =>
        adapter.signIn({
          identity: () => ask(identify),
          onError: (error) => {
            if (host.user() !== user || store.read().holder !== user) return;
            signedIn = undefined;
            store.write({ confirmed: false });
            host.fail(new RelkitPushError(error));
          },
          onMessage: host.received,
        }),
      ),
    ]);
    const state = claim.end(user);
    if (state === "taken back") signOut(user);
    // An attempt refused before the sign-in left the provider with the next user.
    if (state === "another user's" && attempt.status === "fulfilled") {
      inScript = undefined;
      void providerStep(() => adapter.signOut())
        .catch(host.fail)
        .finally(() => store.write({ late: "returned" }));
    }
    if (state === "another user's") void host.settle();
    if (state !== "held") return;
    if (attempt.status === "rejected") throw attempt.reason;
    if (host.user() !== user) return;
    signedIn = user;
    store.write({ confirmed: true });
  };

  return {
    settle,
    keep: claim.keep,
    forget: () => {
      signedIn = undefined;
    },
    ask: async () => {
      // The provider has to know the user before the prompt, and mostly does since the page loaded.
      if (signedIn === undefined || signedIn !== host.user()) await host.settle();
      if (signedIn === undefined || signedIn !== host.user()) return false;
      await providerStep(() => adapter.subscribe());
      return true;
    },
    turnOff: async () => {
      try {
        await providerStep(() => adapter.unsubscribe());
      } catch (error) {
        store.write({ on: true });
        throw error;
      }
    },
  };
}
