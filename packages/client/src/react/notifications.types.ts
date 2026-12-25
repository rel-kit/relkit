import type { ApiRoute, RouteError } from "../api.types.js";
import type { ClientRouteContract } from "../index.types.js";
import type { RelkitWriteError } from "./write-error.js";

/** A query route of the notifications service that answers with `Output`. */
type ServiceQuery<Output> = ApiRoute<
  ClientRouteContract<unknown, Output, unknown> & { readonly operation: "query" }
>;

/** A mutation route of the notifications service. */
type ServiceMutation = ApiRoute<
  ClientRouteContract<unknown, unknown, unknown> & { readonly operation: "mutation" }
>;

/**
 * One notification in a user's inbox.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface InboxItem {
  readonly id: string;
  /** The notification's name, such as `orders.orderShipped`. */
  readonly notification: string;
  readonly title: string;
  readonly body: string | null;
  readonly url: string | null;
  readonly imageUrl: string | null;
  readonly data: Readonly<Record<string, string>> | null;
  readonly createdAt: string;
  readonly seenAt: string | null;
  readonly readAt: string | null;
  readonly archivedAt: string | null;
}

/**
 * One page that `listInbox` returns.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface InboxPage {
  readonly items: readonly InboxItem[];
  readonly nextCursor: string | null;
}

/**
 * What `getSummary` returns: the counts of a badge, and where the live events come from.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface InboxSummary {
  /** Up to 100, which a badge shows as "99+". */
  readonly unseen: number;
  /** Up to 100, which a badge shows as "99+". */
  readonly unread: number;
  readonly userId: string;
  /** The live channel's name, or null when the service has none. */
  readonly channel: string | null;
}

/**
 * The routes `useNotifications` reads: the notifications service's member of `api`. A route the
 * application did not mount is a type error that names it.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsRoutes {
  readonly listInbox: ServiceQuery<InboxPage>;
  readonly getSummary: ServiceQuery<InboxSummary>;
}

/**
 * A notification that has just arrived. The row in `items` follows with the next read.
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationCreated = Pick<InboxItem, "id" | "notification" | "title" | "body" | "url">;

/**
 * Which rows `useNotifications` lists, and what it calls.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UseNotificationsOptions {
  /** `all` (the default) and `unread` leave archived rows out; `archived` lists only those. */
  readonly filter?: "all" | "unread" | "archived";
  /** Rows per page, 1 to 100. The default is 20. */
  readonly pageSize?: number;
  /** False reads nothing and opens no channel. The default is true. */
  readonly enabled?: boolean;
  /** Called once for each notification that arrives while the component is mounted. */
  readonly onCreated?: (notification: NotificationCreated) => void;
}

/**
 * The inbox as `useNotifications` returns it, without the marking actions.
 * @typeParam Service - The notifications service's member of `api`.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsState<Service> {
  /** The loaded rows, newest first. */
  readonly items: readonly InboxItem[];
  /** How many rows the user has not seen, up to 100. */
  readonly unseen: number;
  /** How many rows the user has not read, up to 100. */
  readonly unread: number;
  /** True until the first page is there. */
  readonly isLoading: boolean;
  /** Whether older rows can be loaded. */
  readonly hasMore: boolean;
  readonly isLoadingMore: boolean;
  /** Loads the next page of older rows. */
  readonly loadMore: () => Promise<void>;
  /** Reads the rows and the counts again. */
  readonly refetch: () => Promise<void>;
  /** Why the last read or change failed, or null. */
  readonly error: NotificationsError<
    Service,
    "listInbox" | "getSummary" | "markSeen" | "markRead" | "archive"
  > | null;
}

/**
 * What a hook over the service's routes can fail with; it narrows on `code`.
 * @typeParam Service - The notifications service's member of `api`.
 * @typeParam Word - The routes the hook calls.
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationsError<Service, Word extends string> =
  | RelkitWriteError
  | { [Name in keyof Service & Word]: RouteError<Service[Name]> }[keyof Service & Word];

/** Marking actions by the route each one needs. */
interface NotificationsActions {
  readonly markSeen: {
    /** Marks every row as seen, as when the inbox opens. */
    readonly markSeen: () => Promise<void>;
  };
  readonly markRead: {
    /** Marks the rows with these IDs as read. */
    readonly markRead: (...ids: readonly string[]) => Promise<void>;
    /** Marks every row as read. */
    readonly markAllRead: () => Promise<void>;
  };
  readonly archive: {
    /** Takes the rows with these IDs out of the inbox. */
    readonly archive: (...ids: readonly string[]) => Promise<void>;
  };
}

/** The actions of one route, or none when the application did not mount it. */
type ActionsOf<Service, Word extends keyof NotificationsActions> =
  Service extends Readonly<Record<Word, ServiceMutation>> ? NotificationsActions[Word] : {};

/**
 * What `useNotifications` returns. `markSeen`, `markRead` with `markAllRead`, and `archive` are there
 * when the application mounted their routes. An action shows its change at once, never rejects, and
 * puts a failure in `error` after taking the change back.
 * @typeParam Service - The notifications service's member of `api`.
 * @experimental Notifications are Labs and can change in any release.
 */
export type UseNotificationsResult<Service> = NotificationsState<Service> &
  ActionsOf<Service, "markSeen"> &
  ActionsOf<Service, "markRead"> &
  ActionsOf<Service, "archive">;
