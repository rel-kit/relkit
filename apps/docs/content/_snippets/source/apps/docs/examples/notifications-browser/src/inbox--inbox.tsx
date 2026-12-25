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
