"use client";

/** The archived notifications, page by page, with the route hook alone. */
import { api } from "@relkit/client";
import { useInfiniteRoute } from "@relkit/client/react";

/** Lists archived notifications and loads older ones on demand.
 * @returns The titles loaded so far. */
export function Archived() {
  // #region pages
  const archived = useInfiniteRoute(api.notifications.listInbox, {
    initialPageParam: "",
    input: (cursor) => ({ filter: "archived" as const, ...(cursor && { cursor }) }),
    getNextPageParam: (page) => page.nextCursor,
  });
  // #endregion pages

  if (archived.isPending) return <p>Loading…</p>;
  return (
    <>
      <ul>
        {archived.data?.pages.flatMap(({ items }) =>
          items.map(({ id, title }) => <li key={id}>{title}</li>),
        )}
      </ul>
      {archived.hasNextPage && <button onClick={() => void archived.fetchNextPage()}>Older</button>}
    </>
  );
}
