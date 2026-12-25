"use client";

/** Connects the native browser session hook to RelKit's identity-scoped client cache. */
import { BetterAuthRelkitClientProvider } from "@relkit/better-auth/react";
import { createAuthClient } from "better-auth/react";
import type { ReactNode } from "react";

export const authClient = createAuthClient({ basePath: "/api/auth" });

/** Tells RelKit who is signed in. Without a key, visitors still read public routes.
 * @param props - Frontend content that consumes RelKit hooks.
 * @returns A same-origin provider whose auth endpoints use the native Better Auth client. */
export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const { data } = authClient.useSession();
  const identity = data === null ? {} : { identityKey: data.user.id };
  return (
    <BetterAuthRelkitClientProvider authClient={authClient} {...identity}>
      {children}
    </BetterAuthRelkitClientProvider>
  );
}
