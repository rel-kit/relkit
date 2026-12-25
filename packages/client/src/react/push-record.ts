/** What a browser remembers about its pushes between page loads. */
import { RelkitWriteError } from "./write-error.js";

/** One adapter's record in this browser. */
export interface PushRecord {
  /** Whether the user turned pushes on here. The choice belongs to the browser and stays after a
   * sign-out. */
  readonly on?: boolean;
  /** Whom a push to this browser may still reach, as the server's digest of the user. It is written
   * before a registration starts, so one that was cut off is still taken back. */
  readonly holder?: string | undefined;
  /** Whether the holder's registration went through and was not taken back since. */
  readonly confirmed?: boolean;
  /** A call whose user another tab signed out meanwhile, or whose pushes it turned off. While it is
   * pending only the next page load undoes it, for its own tab still can. Once it returned it may
   * have registered the wrong user, so every tab sets the browser right again. */
  readonly late?: "pending" | "returned" | undefined;
}

/** One adapter's record. Other tabs write it too, and the application may clear the storage. */
export interface PushStore {
  /** Reads the record, or what this page remembers of it when the storage was cleared. */
  readonly read: () => PushRecord;
  /** Changes the record. When the browser does not store it, the change holds for this page. */
  readonly write: (changes: PushRecord) => void;
  /** Takes over what another tab wrote since; undefined when none did. */
  readonly follow: () => { readonly before: PushRecord; readonly now: PushRecord } | undefined;
  /** Throws when the last change was not stored, so that a page load would not know of it. */
  readonly assertStored: () => void;
  /** Stores the record again when the storage was cleared. */
  readonly restore: () => void;
  /** Reads this browser's installation ID, a UUID, and makes it the first time. */
  readonly installationId: () => string;
}

const INSTALLATION_KEY = "relkit.push.installation";

/**
 * Opens the record of one adapter.
 * @param name - Names the service and the adapter.
 * @returns The record's store.
 */
export function pushStore(name: string): PushStore {
  const key = `relkit.push.${name}`;
  let stored = getItem(key);
  let known = parsed(stored);
  let installation = getItem(INSTALLATION_KEY);
  let isStored = true;
  /** What this page knew before another tab's change that it wrote over without following it. */
  let unfollowed: PushRecord | undefined;

  const isUnread = (text: string | null): boolean => text !== null && text !== stored;
  const read = (): PushRecord => {
    const text = getItem(key);
    return isUnread(text) ? parsed(text) : known;
  };
  const write = (changes: PushRecord): void => {
    if (isUnread(getItem(key))) unfollowed ??= known;
    known = { ...read(), ...changes };
    const text = JSON.stringify(known);
    isStored = setItem(key, text);
    if (isStored) stored = text;
  };
  return {
    read,
    write,
    follow: () => {
      const text = getItem(key);
      if (!isUnread(text) && unfollowed === undefined) return undefined;
      const before = unfollowed ?? known;
      unfollowed = undefined;
      known = read();
      stored = text ?? stored;
      return { before, now: known };
    },
    assertStored: () => {
      if (isStored) return;
      throw new RelkitWriteError(
        "not-sent",
        "The browser stores nothing more, so the next page load does not know of this change.",
      );
    },
    restore: () => {
      const isEmpty = known.holder === undefined && known.late === undefined;
      if (isEmpty || getItem(key) !== null) return;
      write({});
      if (installation !== null) setItem(INSTALLATION_KEY, installation);
    },
    installationId: () => {
      installation ??= getItem(INSTALLATION_KEY) ?? crypto.randomUUID();
      setItem(INSTALLATION_KEY, installation);
      return installation;
    },
  };
}

function parsed(text: string | null): PushRecord {
  try {
    return Object(JSON.parse(text ?? "{}")) as PushRecord;
  } catch {
    return {};
  }
}

/** A server has no storage, and a browser may close it. */
function getItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
