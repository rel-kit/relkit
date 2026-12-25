/** The limits of the notifications worker (Labs, design D8), in one place because they depend on each other. */

/** How long one call may take before its signal aborts. */
export const CALL_TIMEOUT_MS = 30_000;

/**
 * How long a claim holds a delivery. It is longer than a call and the reads before it, so another
 * instance takes the delivery only from one that has died.
 */
export const LEASE_MS = 60_000;

/** The calls of one connection that run at the same time. */
export const MAX_CALLS = 10;

/** The deliveries one look for work returns. */
export const BATCH = 100;

/** How long the worker waits before it looks again, when it found nothing. */
export const POLL_MS = 1_000;

/** The least a call waits for another one about the same member of a group; at most twice it. */
export const BUSY_WAIT_MS = 500;

/** How often, and how many times, the older of two such calls looks whether the other has ended. */
export const TURN_LOOK_MS = 100;
export const TURN_LOOKS = 20;

/** The calls a delivery gets before it has failed. */
export const MAX_ATTEMPTS = 6;

/** How long a refused connection rests. */
export const CONNECTION_PAUSE_MS = 5 * 60_000;
