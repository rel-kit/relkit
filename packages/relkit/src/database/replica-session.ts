/**
 * Read replicas and read-your-writes for one invocation. A function with `databaseAccess: "read"`
 * cannot write: a write method, `transaction` or `query` fails with `RELKIT_DB_READ_ONLY` before
 * any statement runs. Its reads go to a replica only when that replica has replayed the caller's
 * last write, the position its causal token carries for the entry; otherwise they go to the
 * primary. The choice is made once per invocation, at its first read, and every read records it on
 * its span as `relkit.database.target` with `relkit.database.target_reason`. A write function reads
 * and writes on the primary, so every read after its first write sees it; when it commits a write,
 * the primary's position is recorded for the caller's next token.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { frameworkTrace } from "../invocation/public-trace.js";
import { databaseError } from "./database-errors.js";
import type { InvocationSession } from "./invocation-session.types.js";
import { primaryPosition, replicaHasPosition } from "./replica-positions.js";
import type { DatabaseDialect, SessionPort } from "./session.types.js";

/** The replicas of one opened entry. */
export interface ReplicaSet {
  readonly entry: string;
  readonly dialect: DatabaseDialect;
  readonly primary: MikroORM;
  readonly replicas: readonly { readonly name: string; readonly orm: MikroORM }[];
  /** How long a read waits for a replica to catch up before it reads from the primary. */
  readonly waitMs: number;
}

/** How one invocation reaches its databases. */
export interface InvocationRouting {
  /** `"read"` for a function with `databaseAccess: "read"`. */
  readonly access: "read" | "write";
  /** `"eventual"` reads from a replica without checking its position. */
  readonly consistency?: "causal" | "eventual";
  /** The positions of the caller's causal token, by entry. */
  readonly positions?: Readonly<Record<string, string>>;
  /** Receives the primary's position after a commit that wrote, for the caller's next token. */
  readonly record?: (entry: string, position: string) => void;
  /** The signed-in user's id for the audit trail, from `context.auth`. */
  readonly actor?: () => Promise<string | null>;
}

/** Why a read went where it went. */
export type RouteReason =
  "write-function" | "no-replica" | "eventual" | "no-token" | "caught-up" | "replica-behind";

/** Where an invocation's reads go. */
interface Route {
  readonly target: "primary" | "replica";
  readonly reason: RouteReason;
  readonly orm?: MikroORM;
  readonly replica?: string;
}

/** The position recorded when the primary's cannot be read: no replica ever matches it. */
const UNKNOWN_POSITION = "unknown";

/**
 * Chooses where a read invocation's reads go.
 * @param set - The entry's replicas.
 * @param routing - The invocation's access, consistency and token.
 * @returns The route.
 */
async function chooseRoute(
  set: ReplicaSet | undefined,
  routing: InvocationRouting,
): Promise<Route> {
  if (routing.access === "write") return { target: "primary", reason: "write-function" };
  if (set === undefined || set.replicas.length === 0)
    return { target: "primary", reason: "no-replica" };
  const pick = set.replicas[Math.floor(Math.random() * set.replicas.length)]!;
  const replica = (reason: RouteReason, chosen = pick): Route => ({
    target: "replica",
    reason,
    orm: chosen.orm,
    replica: chosen.name,
  });
  if (routing.consistency === "eventual") return replica("eventual");
  const position = routing.positions?.[set.entry];
  if (position === undefined) return replica("no-token");
  const checks = set.replicas.map(async (candidate) => {
    if (!(await replicaHasPosition(candidate.orm, set.dialect, position, set.waitMs)))
      throw new Error("behind");
    return candidate;
  });
  try {
    return replica("caught-up", await Promise.any(checks));
  } catch {
    return { target: "primary", reason: "replica-behind" };
  }
}

/**
 * Wraps an invocation session with replica routing, read-only enforcement and the recording of
 * the commit position.
 * @param base - The entry's invocation session.
 * @param set - The entry's replicas, when it has some.
 * @param routing - The invocation's access, consistency and token.
 * @returns The session.
 */
export function routedSession(
  base: InvocationSession,
  set: ReplicaSet | undefined,
  routing: InvocationRouting,
): InvocationSession {
  let route: Promise<Route> | undefined;
  const observed = set !== undefined || routing.access === "read";
  const read = async <Value>(run: (em: SqlEntityManager) => Promise<Value>): Promise<Value> => {
    const chosen = await (route ??= chooseRoute(set, routing));
    if (observed)
      frameworkTrace.setAttributes({
        "relkit.database.target": chosen.target,
        "relkit.database.target_reason": chosen.reason,
        ...(chosen.replica === undefined ? {} : { "relkit.database.replica": chosen.replica }),
      });
    if (chosen.orm === undefined) return base.port.read(run);
    return run(chosen.orm.em.fork() as SqlEntityManager);
  };
  const readOnly = (): never => {
    throw databaseError(
      "RELKIT_DB_READ_ONLY",
      'this function has databaseAccess: "read", which cannot write; nothing was written',
    );
  };
  const port: SessionPort = withActor(
    {
      ...base.port,
      read,
      ...(routing.access === "read"
        ? { write: async () => readOnly(), transaction: async () => readOnly() }
        : {}),
    },
    routing.actor,
  );
  return Object.freeze({
    port,
    wrote: base.wrote,
    commit: async () => {
      await base.commit();
      if (routing.access !== "write" || !base.wrote() || set === undefined) return;
      if (set.replicas.length === 0 || routing.record === undefined) return;
      // The write is kept; a position that cannot be read sends the next reads to the primary.
      const position = await primaryPosition(set.primary, set.dialect).catch(() => undefined);
      routing.record(set.entry, position ?? UNKNOWN_POSITION);
    },
    rollback: base.rollback,
    // A nested call commits into its caller, which records the position.
    child: () => {
      const { record: _record, ...nested } = routing;
      return routedSession(base.child(), set, nested);
    },
  });
}

/**
 * Gives a session, and the session of every transaction it opens, the audit trail's actor.
 * @param session - The session.
 * @param actor - The signed-in user's id, if the invocation has one.
 * @returns The session.
 */
function withActor(session: SessionPort, actor: SessionPort["actor"]): SessionPort {
  if (actor === undefined) return Object.freeze(session);
  return Object.freeze({
    ...session,
    actor,
    transaction: <Value>(run: (inner: SessionPort) => Promise<Value>) =>
      session.transaction((inner) => run(withActor(inner, actor))),
  });
}
