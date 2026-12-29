/** The codes and advice of an application that does not run, apart from what builds the records. */

/** An error the application raised while it loaded or started. */
export const APP_START_FAILED = "RELKIT_APP_START_FAILED";

/** An application that ended after it was ready. */
export const APP_EXITED = "RELKIT_APP_EXITED";

/** What to look for when the application answered nothing. */
export const SLOW_START =
  "Look for startup code that waits, such as a connection or an `await` outside of a function.";
