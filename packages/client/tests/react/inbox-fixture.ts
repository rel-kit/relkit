import type { InboxItem, InboxPage, InboxSummary } from "../../src/react/notifications.types.js";
import { backend, fixtureApi, type Backend, type FixtureRoute } from "./backend-fixture.js";

/** The notifications service as an application that mounted every inbox route has it. */
export interface InboxRoutes {
  readonly listInbox: FixtureRoute<"query", unknown, InboxPage>;
  readonly getSummary: FixtureRoute<"query", unknown, InboxSummary>;
  readonly markSeen: FixtureRoute<"mutation", unknown, unknown>;
  readonly markRead: FixtureRoute<"mutation", unknown, unknown>;
  readonly archive: FixtureRoute<"mutation", unknown, unknown>;
}

/** The service under another name than its default, as `alerts`. */
export const { alerts } = fixtureApi<{ readonly alerts: InboxRoutes }>();

/** A server that holds one inbox in memory. */
export interface InboxServer extends Backend {
  /** Rows, newest first. */
  items: InboxItem[];
  channel: string | null;
  /** Runs before a route answers and after it read the rows; a rejection is its answer. */
  before: (route: string) => Promise<void> | void;
  readonly count: (route: string) => number;
}

/**
 * Builds a row whose ID and time follow from its number.
 * @param number - Its place in time; a higher one is newer.
 * @returns An unseen and unread row.
 */
export function item(number: number): InboxItem {
  return {
    id: `item-${number}`,
    notification: "orders.orderShipped",
    title: `Order ${number}`,
    body: null,
    url: null,
    imageUrl: null,
    data: null,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, number)).toISOString(),
    seenAt: null,
    readAt: null,
    archivedAt: null,
  };
}

/**
 * Serves the inbox routes over rows a test can change.
 * @param items - Rows, newest first.
 * @returns The server's rows, channel, delays and calls.
 */
export function inboxServer(items: InboxItem[]): InboxServer {
  const at = "2026-02-01T00:00:00.000Z";
  const change = (ids: readonly string[] | undefined, fields: Partial<InboxItem>): void => {
    server.items = server.items.map((row) =>
      ids === undefined || ids.includes(row.id) ? { ...row, seenAt: at, ...fields } : row,
    );
  };
  const answer = async <Output>(route: string, read: () => Output): Promise<Output> => {
    const output = read();
    await server.before(route);
    return output;
  };
  const listed = (): InboxItem[] => server.items.filter((row) => row.archivedAt === null);
  const mark = (route: string, fields: Partial<InboxItem>) => async (input: MarkInput) => {
    await server.before(route);
    change(input.ids, fields);
    return { changed: 1 };
  };
  const server: InboxServer = Object.assign(
    backend({
      queries: {
        "alerts.listInbox": ({ filter, limit, cursor }: ListInput) =>
          answer("listInbox", () => {
            const rows = filter === "unread" ? listed().filter((row) => !row.readAt) : listed();
            const from = cursor === undefined ? 0 : rows.findIndex(({ id }) => id === cursor) + 1;
            const page = rows.slice(from, from + limit);
            const more = from + limit < rows.length;
            return { items: page, nextCursor: more ? page.at(-1)!.id : null };
          }),
        "alerts.getSummary": () =>
          answer("getSummary", () => ({
            unseen: Math.min(100, listed().filter((row) => row.seenAt === null).length),
            unread: Math.min(100, listed().filter((row) => row.readAt === null).length),
            userId: server.session,
            channel: server.channel,
          })),
      },
      mutations: {
        "alerts.markSeen": mark("markSeen", {}),
        "alerts.markRead": mark("markRead", { readAt: at }),
        "alerts.archive": mark("archive", { archivedAt: at }),
      },
    }),
    {
      items,
      channel: "alerts.inbox" as string | null,
      before: () => undefined,
      count: (route: string) => server.calls.filter(([name]) => name === `alerts.${route}`).length,
    },
  );
  return server;
}

interface ListInput {
  readonly filter: string;
  readonly limit: number;
  readonly cursor?: string;
}

interface MarkInput {
  readonly ids?: readonly string[];
}
