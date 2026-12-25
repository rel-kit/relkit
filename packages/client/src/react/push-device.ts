/** Keeps this browser's address at the notifications service, for a provider that sends to devices. */
import type { DeviceAddress, DevicePushClient } from "relkit/notifications/provider";
import { askPushPermission, pushPermission } from "./push-browser.js";
import { pushClaim } from "./push-claim.js";
import { providerStep } from "./push-error.js";
import type { PushHost, PushTarget } from "./push-target.types.js";

/**
 * Builds the target of an adapter that gives the browser an address.
 * @param adapter - The adapter's browser half.
 * @param host - The controller that owns the target.
 * @returns The target.
 */
export function deviceTarget(adapter: DevicePushClient, host: PushHost): PushTarget {
  const { store } = host;
  const claim = pushClaim(store);
  let address: DeviceAddress | undefined;
  let registered: string | undefined;
  /** Whose address it is: another tab may have ended one user's and started the next one's. */
  let owner: string | undefined;
  /** A removal that has to be tried again finds the address dead already. */
  let isDead = false;

  const forget = (): void => {
    address = undefined;
    registered = undefined;
    isDead = false;
  };

  const settle = async (): Promise<void> => {
    const user = host.user();
    const { on = false, holder, confirmed = false, late } = store.read();
    if (user === undefined && on && !host.hasLeft()) return;

    const isAllowed = pushPermission() === "granted";
    const isHeld = confirmed && late === undefined && holder === user;
    if (typeof user !== "string" || !on || !isAllowed || !isHeld || owner !== user) {
      address = undefined;
      registered = undefined;
    }
    const wanted = typeof user === "string" && on && isAllowed;
    const isReachable = holder !== undefined || late !== undefined;
    if (isReachable && (!on || holder !== user))
      await leave().catch((error: unknown) => {
        // Registering the next user replaces the device, so only a browser that stays off reports it.
        if (!wanted) throw error;
      });
    else if (isHeld && !isAllowed) store.write({ confirmed: false });
    if (wanted) await register(user);
  };

  /** Two barriers: the address is made dead here, and the device is removed at the service. */
  const leave = async (): Promise<void> => {
    const { holder } = store.read();
    store.write({ confirmed: false });
    const call = host.session();
    const [, removal] = await Promise.allSettled([
      isDead ? undefined : adapter.unregister().then(() => (isDead = true)),
      call("unregisterDevice", { installationId: store.installationId() }),
    ]);
    if (removal.status === "rejected") throw removal.reason;
    isDead = false;
    const record = store.read();
    // Another tab may have registered somebody meanwhile.
    if (record.holder === holder && record.confirmed !== true)
      store.write({ holder: undefined, late: undefined });
  };

  const register = async (user: string): Promise<void> => {
    claim.start(user);
    isDead = false;
    owner = user;
    const [attempt] = await Promise.allSettled([announce(user)]);
    const state = claim.end(user);
    if (state === "another user's") {
      // The call may have replaced the next user's registration, also when its answer got lost.
      if (attempt.status === "rejected" || attempt.value) store.write({ late: "returned" });
      void host.settle();
    } else if (state === "taken back" || store.read().on !== true) {
      forget();
      await leave();
    } else if (attempt.status === "rejected") throw attempt.reason;
    else if (attempt.value) store.write({ confirmed: true });
  };

  /** Gets the address and tells the service, unless the user is gone by then. */
  const announce = async (user: string): Promise<boolean> => {
    address ??= await providerStep(() =>
      adapter.register({
        onAddress: (next) => {
          if (address === undefined) return;
          address = next;
          void host.settle();
        },
        onMessage: host.received,
      }),
    );
    if (host.user() !== user || !isWanted(user)) return false;

    const registration = JSON.stringify([user, address]);
    if (registration === registered) return store.read().confirmed === true;
    const call = host.session();
    const device = {
      installationId: store.installationId(),
      adapter: adapter.adapter,
      platform: "web",
      address,
      locale: adapter.locale ?? navigator.language,
    };
    // One retry: two registrations at once can meet in a deadlock, which the database ends for one.
    await call("registerDevice", device).catch((error: unknown) => {
      if (!isWanted(user)) throw error;
      return call("registerDevice", device);
    });
    registered = registration;
    return true;
  };

  const isWanted = (user: string): boolean =>
    claim.state(user) === "held" && store.read().on === true;

  return {
    settle,
    keep: claim.keep,
    forget,
    ask: async () => {
      await askPushPermission();
      return true;
    },
    turnOff: settle,
  };
}
