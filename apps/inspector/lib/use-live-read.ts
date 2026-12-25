"use client";

import { useEffect, useState } from "react";
import { notificationFailure } from "./notification-model";

/** How often an open list is read again; the worker makes its calls apart from any request. */
const LIVE_READ_MS = 5_000;

/** A value that is read again while its list is open, with the failure of the last read. */
export interface LiveRead<Value> {
  /** The last answer; it stays while a later read fails. */
  readonly value: Value | undefined;
  readonly failure: string;
}

/**
 * Reads a value now, whenever `refresh` changes, and every few seconds while the tab is visible.
 * @param read - Reads the value; a new function starts over, so the caller keeps it stable.
 * @param refresh - A count the caller raises to read at once, such as after a test send.
 * @returns The last answer and the last failure.
 */
export function useLiveRead<Value>(read: () => Promise<Value>, refresh: number): LiveRead<Value> {
  const [state, setState] = useState<LiveRead<Value>>({ value: undefined, failure: "" });

  useEffect(() => {
    let isCurrent = true;
    let isReading = false;
    const load = async () => {
      if (isReading) return;
      isReading = true;
      try {
        const value = await read();
        if (isCurrent) setState({ value, failure: "" });
      } catch (error) {
        if (isCurrent) setState((current) => ({ ...current, failure: notificationFailure(error) }));
      } finally {
        isReading = false;
      }
    };

    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") void load();
    }, LIVE_READ_MS);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [read, refresh]);

  return state;
}
