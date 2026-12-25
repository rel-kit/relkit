/** The parts of a browser that web push needs, typed here since this package also builds for servers. */

/** What the user answered the browser about notifications. */
export type BrowserPermission = "default" | "denied" | "granted";

interface PushBrowser extends EventTarget {
  readonly document: EventTarget;
  readonly Notification: {
    readonly permission: BrowserPermission;
    requestPermission(): Promise<BrowserPermission>;
  };
}

const browser = globalThis as unknown as PushBrowser;

/**
 * Tells whether this is a page, which has one user at a time.
 * @returns False on a server.
 */
export function isPage(): boolean {
  return "document" in globalThis;
}

/**
 * Tells whether this browser has web push and can remember it. It asks the user nothing.
 * @returns False on a server, in a browser without web push and where storage is closed.
 */
export function canPush(): boolean {
  if (!["document", "Notification", "PushManager"].every((name) => name in globalThis))
    return false;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
  const probe = "relkit.push.probe";
  try {
    localStorage.setItem(probe, probe);
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads the user's last answer. Only for a browser with web push.
 * @returns The permission.
 */
export function pushPermission(): BrowserPermission {
  return browser.Notification.permission;
}

/**
 * Shows the browser's prompt, or resolves at once when the user has answered before.
 * @returns The permission.
 */
export function askPushPermission(): Promise<BrowserPermission> {
  return browser.Notification.requestPermission();
}

/** What a page does when something changes around it. */
export interface BrowserEvents {
  /** The connection is back. */
  readonly online: () => void;
  /** Another tab changed the storage. */
  readonly storage: () => void;
  /** The user leaves the page. */
  readonly pagehide: () => void;
  /** The page is shown or hidden. */
  readonly visibilitychange: () => void;
}

/**
 * Calls back when something changes around the page.
 * @param events - What to call.
 * @returns A function that stops all of it.
 */
export function followBrowser(events: BrowserEvents): () => void {
  const { visibilitychange, ...others } = events;
  browser.document.addEventListener("visibilitychange", visibilitychange);
  for (const [name, listener] of Object.entries(others)) browser.addEventListener(name, listener);
  return () => {
    browser.document.removeEventListener("visibilitychange", visibilitychange);
    for (const [name, listener] of Object.entries(others))
      browser.removeEventListener(name, listener);
  };
}
