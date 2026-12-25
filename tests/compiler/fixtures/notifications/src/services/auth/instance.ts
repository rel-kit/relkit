/** What `betterAuth()` returns, as far as the check reads it. */
interface Session {
  readonly session: { readonly id: string };
  readonly user: { readonly id: string; readonly email: string };
}

export const instance = {
  options: {},
  handler: async () => new Response(null, { status: 404 }),
  api: {},
  $Infer: {} as { readonly Session: Session },
};
