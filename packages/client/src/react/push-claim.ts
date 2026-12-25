/** Notices that another tab took back a registration whose call is still on its way. */
import type { PushStore } from "./push-record.js";

/** How the record stands towards a call for one user. */
type ClaimState =
  | "held"
  /** Another tab ended the user's pushes, and the call may have started them again. */
  | "taken back"
  /** Another tab ended them and started the next user's. */
  | "another user's";

/** The user this page registers, from before the first call until the last one returned. */
export interface PushClaim {
  /** Writes the user down first, for a page load that knew nothing could not take it back. */
  readonly start: (user: string) => void;
  /** Reads how the record stands towards the user. */
  readonly state: (user: string) => ClaimState;
  /** Writes down that a call is on its way for nobody, should this page close before it returns. */
  readonly keep: () => void;
  /** Ends the claim. A registration that was taken back is written down until it is undone. */
  readonly end: (user: string) => ClaimState;
}

/**
 * Follows the calls of one target.
 * @param store - The adapter's record.
 * @returns The claim, which no user has yet.
 */
export function pushClaim(store: PushStore): PushClaim {
  let isOpen = false;

  const state = (user: string): ClaimState => {
    const { holder } = store.read();
    if (holder === undefined) return "taken back";
    return holder === user ? "held" : "another user's";
  };
  return {
    state,
    start: (user) => {
      const { holder, confirmed = false } = store.read();
      store.write({ holder: user, confirmed: confirmed && holder === user, late: undefined });
      store.assertStored();
      isOpen = true;
    },
    keep: () => {
      const { holder, late } = store.read();
      if (isOpen && holder === undefined && late === undefined) store.write({ late: "pending" });
    },
    end: (user) => {
      const ended = state(user);
      isOpen = false;
      if (ended === "taken back") store.write({ late: "returned" });
      return ended;
    },
  };
}
