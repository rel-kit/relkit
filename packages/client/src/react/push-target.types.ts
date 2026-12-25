import type { ReceivedPush } from "relkit/notifications/provider";
import type { PushStore } from "./push-record.js";
import type { PushCall } from "./push-session.js";

/** What a target needs of the controller that owns it. */
export interface PushHost {
  readonly store: PushStore;
  /** Takes the calls of the page's current session, which stay that session's. */
  readonly session: () => PushCall;
  /** The signed-in user, null when nobody is, or undefined while that is not known. */
  readonly user: () => string | null | undefined;
  /** Whether the user before is gone although the next one is not known yet. */
  readonly hasLeft: () => boolean;
  /** Settles the target after what runs now. It never rejects. */
  readonly settle: () => Promise<void>;
  readonly fail: (error: unknown) => void;
  readonly received: (push: ReceivedPush) => void;
}

/** How pushes work with one kind of provider. Only `ask` runs beside another operation. */
export interface PushTarget {
  /** Brings the browser in line with the signed-in user and the remembered choice. */
  readonly settle: () => Promise<void>;
  /** Drops what this page knows of a registration that another tab ended. */
  readonly forget: () => void;
  /** Keeps the record of a call on its way when another tab removed it. It waits for nothing. */
  readonly keep: () => void;
  /** Asks for permission, at once where it can, since a browser may refuse a prompt that comes long
   * after the click. It resolves to false when there was no point in asking. */
  readonly ask: () => Promise<boolean>;
  /** Carries out that the user turned pushes off. */
  readonly turnOff: () => Promise<void>;
}
