"use client";

/** The signed-in user's inbox: the rows, the badge and the marks. */
import { api } from "@relkit/client";
import { useNotifications } from "@relkit/client/react";
import { useState } from "react";

/** Lists the inbox and shows the title of what has just arrived.
 * @returns The inbox, or that it is loading. */
export function Inbox() {
  // #region inbox
  const [latest, setLatest] = useState("");
  const inbox = useNotifications(api.notifications, {
    onCreated: ({ title }) => setLatest(title),
  });

  if (inbox.isLoading) return <p>Loading…</p>;
  return (
    <section>
      <h2>Inbox ({inbox.unread > 99 ? "99+" : inbox.unread})</h2>
      <p role="status">{latest}</p>
      {inbox.error && <p role="alert">{inbox.error.message}</p>}
      <button onClick={() => void inbox.markAllRead()}>Mark all as read</button>
      <ul>
        {inbox.items.map(({ id, title, readAt }) => (
          <li key={id}>
            {title}
            {readAt === null && <button onClick={() => void inbox.markRead(id)}>Read</button>}
          </li>
        ))}
      </ul>
      {inbox.hasMore && <button onClick={() => void inbox.loadMore()}>Older</button>}
    </section>
  );
  // #endregion inbox
}
