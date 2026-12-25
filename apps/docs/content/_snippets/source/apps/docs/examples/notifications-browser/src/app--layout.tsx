/** Keeps this browser's registration right on every page and after a sign-out.
 * @returns The title of a push that arrived while the page is open. */
function Pushes() {
  const [latest, setLatest] = useState("");
  usePush(api.notifications, pushClient, { onMessage: ({ title }) => setLatest(title) });
  return <p role="status">{latest}</p>;
}

/** Tells RelKit who is signed in. Without a key, visitors still read public routes.
 * @param props - The page.
 * @returns The page inside the client provider. */
export function RootLayout({ children }: { readonly children: ReactNode }) {
  const { data } = authClient.useSession();
  const identity = data === null ? {} : { identityKey: data.user.id };
  return (
    <BetterAuthRelkitClientProvider authClient={authClient} {...identity}>
      <Pushes />
      {children}
    </BetterAuthRelkitClientProvider>
  );
}
