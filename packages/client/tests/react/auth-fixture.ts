import { act, createElement, useSyncExternalStore, type ReactNode } from "react";
import type { RelkitClientProviderProps } from "../../src/react/context.js";

interface Session {
  readonly session: { readonly id: string };
  readonly user: { readonly id: string };
}

interface AuthState {
  readonly data: Session | null;
  readonly isPending: boolean;
}

/** The provider of `@relkit/better-auth`, which a test outside this package hands over. */
export type AuthProvider = (
  props: RelkitClientProviderProps & {
    readonly authClient: { readonly useSession: () => AuthState };
  },
) => ReactNode;

/** A browser auth client whose session a test sets, below the provider as the docs compose it. */
export function authPage(Provider: AuthProvider, user: string) {
  const sessionOf = (id: string): Session => ({ session: { id: `session-${id}` }, user: { id } });
  let state: AuthState = { data: sessionOf(user), isPending: false };
  const listeners = new Set<() => void>();
  const listen = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const useSession = () => useSyncExternalStore(listen, () => state);
  const authClient = { useSession };
  const change = (next: AuthState) =>
    act(async () => {
      state = next;
      for (const listener of listeners) listener();
    });

  /** Takes no query client, so each new session starts a client of its own. */
  const provider = ({ baseUrl, transport, children }: RelkitClientProviderProps): ReactNode => {
    const { data } = useSession();
    return createElement(Provider, {
      authClient,
      children,
      ...(baseUrl === undefined ? {} : { baseUrl }),
      ...(transport === undefined ? {} : { transport }),
      ...(data === null ? {} : { identityKey: data.user.id }),
    });
  };
  return {
    provider,
    /** Better Auth forgets the session and asks the server for it again. */
    pend: () => change({ data: null, isPending: true }),
    become: (next: string | null) =>
      change({ data: next === null ? null : sessionOf(next), isPending: false }),
  };
}
