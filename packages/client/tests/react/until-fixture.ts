import { act } from "react";
import { vi } from "vitest";

/**
 * Lets the tree work until an expectation holds.
 * @param expectation - Throws until the awaited state is reached.
 */
export async function until(expectation: () => void): Promise<void> {
  await vi.waitFor(async () => {
    await act(async () => undefined);
    expectation();
  });
}

/** Gives what is under way time to finish, for a test that expects nothing more to happen. */
export async function settled(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1)
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 1)));
}
