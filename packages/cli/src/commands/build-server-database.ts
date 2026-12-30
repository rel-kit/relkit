/**
 * Emits the generated server's database-session wiring for services of `relkit/database`: opening a
 * service from its entry, one session per invocation that commits before the response, nested calls
 * that join their caller in a savepoint, and the transaction mode of each function. The emitted code
 * runs inside the server source beside `build-server-invocation.ts`.
 */
export const SERVER_DATABASE_SOURCE = `
/** The open services of relkit/database, by service ID. */
async function relkitDatabaseActivations() {
  const startups = [...(databaseNode === undefined ? [] : [[databaseNode.id, databaseStartup]]), ...otherDatabaseStartups];
  const entries = await Promise.all(startups.map(([id, startup]) => startup.then((active) => [id, active])));
  return new Map(entries.filter(([, active]) => active.bind !== undefined));
}

/**
 * Runs one top-level invocation with a session per database service of relkit/database: a
 * returned value commits before the caller receives it, and a failure or an abort rolls back.
 * A call made inside a running invocation joins its sessions.
 */
async function withDatabaseSessions(request, run) {
  if (databaseSessionStorage.getStore() !== undefined) return run();
  const activations = await relkitDatabaseActivations();
  if (activations.size === 0) return run();
  // transaction: "per-call" (the default of agent functions and streaming outputs) commits each write on its own.
  const node = graph.nodes.find((candidate) => candidate.kind === "function" && candidate.id === request.functionId);
  if (relkitDatabase.transactionModeOf(node) === "per-call") return run();
  return relkitDatabase.runDatabaseInvocation(activations, {
    functionId: request.functionId,
    routing: databaseRouting(node),
    ...(typeof application?.telemetry?.database?.longTransactionMs === "number" ? { longTransactionMs: application.telemetry.database.longTransactionMs } : {}),
    // A client abort, a timeout or shutdown past its grace period rolls the writes back.
    signal: request.signal === undefined ? shutdownController.signal : AbortSignal.any([request.signal, shutdownController.signal]),
    // The publish record: whether each held publish or trigger was sent or dropped. The report
    // below is the record of one that failed: it names the same send, and says why.
    settled: (outcome) => outcome.outcome === "failed" ? undefined : writeRuntimeLog({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "info", component: "runtime.database", message: "The " + outcome.kind + " " + outcome.id + " to " + outcome.target + " was " + outcome.outcome + ".", fields: { kind: outcome.kind, id: outcome.id, target: outcome.target, outcome: outcome.outcome }, functionId: request.functionId }),
    // A provider may quote the event it refused, which production does not write.
    report: ({ code, message, cause }) => recordRuntimeFailure("runtime.database", message, Object.assign(new Error(message, { cause }), { failure: codedFailure({ code, message, causes: [environment === "production" ? namedCause(cause, code) : failureFrom(cause, code)] }) }), "direct", { code, functionId: request.functionId }),
  }, (invocation) => databaseSessionStorage.run({ invocation, activations, children: new Map() }, run));
}

/**
 * How an invocation reaches its databases: a function with databaseAccess: "read" reads from a
 * replica that has replayed the caller's causal token, and a write function's commit records the
 * primary's position for the response's token.
 */
function databaseRouting(node) {
  const causal = causalStorage.getStore();
  return {
    access: node?.databaseAccess === "read" ? "read" : "write",
    ...(node?.consistency === "eventual" ? { consistency: "eventual" } : {}),
    ...(causal === undefined ? {} : { positions: causal.positions }),
    // The audit trail's actor: the signed-in user of the request, when there is one.
    actor: async () => {
      const session = await authRequestStorage.getStore()?.getSession?.().catch(() => null);
      return typeof session?.user?.id === "string" ? session.user.id : null;
    },
    record: (entry, position) => {
      if (causal === undefined) return;
      causal.positions = { ...causal.positions, [entry]: position };
      causal.changed = true;
    },
  };
}

/**
 * Runs one HTTP request with its causal token: the positions of the relkit-causal-token header or
 * the relkit_causal cookie go to the request's read functions when this application signed them,
 * and when a write commits, the response carries the new signed token in both.
 */
async function withCausalToken(request, run) {
  if (databaseNodes.length === 0) return run();
  const keys = await (causalKeys ??= relkitDatabase.causalKeys({ secret: process.env.RELKIT_CAUSAL_SECRET, previous: process.env.RELKIT_CAUSAL_SECRET_PREVIOUS }));
  const causal = { positions: await relkitDatabase.requestCausalPositions(request, keys), changed: false };
  const response = await causalStorage.run(causal, run);
  return causal.changed ? relkitDatabase.withCausalToken(response, causal.positions, request, keys) : response;
}

/** The keys that sign the causal token: RELKIT_CAUSAL_SECRET, or a key of this process. */
let causalKeys;

/**
 * The sessions an invocation's context binds to: the top-level invocation's own, or, for a
 * function called by another in this process, a child that joins them in a savepoint of its own.
 */
function invocationDatabaseSessions(invocationId, parentId) {
  const store = databaseSessionStorage.getStore();
  if (store === undefined) return undefined;
  store.root ??= invocationId;
  if (store.root === invocationId) return store.invocation;
  let child = store.children.get(invocationId);
  if (child === undefined) {
    // A call nested in a nested call joins that call's savepoint, and hands it its held sends.
    const parent = (parentId === undefined ? undefined : store.children.get(parentId)) ?? store.invocation;
    child = relkitDatabase.openDatabaseInvocation(store.activations, parent);
    store.children.set(invocationId, child);
  }
  return child;
}

/** Releases a nested call's savepoint when it succeeds, and rolls back to it when it fails. */
async function settleNestedDatabaseCall(event) {
  const store = databaseSessionStorage.getStore();
  const child = store?.children.get(event.record.id);
  if (child === undefined) return;
  store.children.delete(event.record.id);
  if (event.outcome === "success") await child.commit();
  else await child.rollback();
}

/**
 * Checks, at startup, each service of relkit/database against the migrations the build lists, and
 * applies nothing. A pending migration keeps the server not ready with RELKIT_DB_MIGRATION_PENDING;
 * an applied migration the build does not list (a rolled-back deploy) is one RELKIT_DB_MIGRATION_UNKNOWN
 * warning, and the server is ready. Receives the default service, whose resource is still starting.
 */
async function relkitMigrationsReady(active) {
  const others = await Promise.all(otherDatabaseStartups.map(([id, startup]) => startup.then((value) => [id, value])));
  const services = [...(databaseNode === undefined ? [] : [[databaseNode.id, active]]), ...others].filter(([, value]) => value.bind !== undefined);
  let ready = true;
  for (const [id, value] of services) {
    const log = (level, code, message, count, failure) => writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level, component: "runtime.database", message, fields: { code, database: id, migrations: count, ...(failure === undefined ? {} : { failure }) }, generationId, graphHash, source: "direct" }));
    let check;
    try {
      check = await relkitDatabase.checkMigrations(value, runtimeManifest.databaseMigrations?.[id] ?? []);
    } catch (error) {
      ready = false;
      const code = "RELKIT_DB_MIGRATE_FAILED";
      const message = "The migration log of " + id + " could not be read; the server is not ready.";
      log("error", code, message, 0, codedFailure({ code, message, causes: [failureFrom(error, code)] }));
      continue;
    }
    if (check.pending.length > 0) {
      ready = false;
      log("error", "RELKIT_DB_MIGRATION_PENDING", id + " has " + check.pending.length + " pending migration(s): " + check.pending.join(", ") + ". Run relkit db migrate up, or node server/migrate.js in the image; the server applies nothing and is not ready until then.", check.pending.length);
    }
    if (check.unknown.length > 0)
      log("warn", "RELKIT_DB_MIGRATION_UNKNOWN", id + " has applied migration(s) this build does not list: " + check.unknown.join(", ") + ". The server never runs down; roll the schema back yourself if you need to.", check.unknown.length);
  }
  if (ready) runtimeOwner.setReady("database", true);
}

/** Opens a service of relkit/database from its database entry, with this runtime's SQLite dialect. */
function openRelkitDatabase(node, service) {
  if (storeError !== undefined) return Promise.reject(storeError);
  let connection;
  try {
    connection = relkitDatabase.databaseEntryConnection(application, node.capability.connection, storeValues);
  } catch (error) {
    return Promise.reject(error);
  }
  if (connection === undefined) return Promise.reject(new Error("The database service needs a database entry in defineApp."));
  return relkitDatabase.activateDatabaseService(service, {
    connection,
    sqliteDialect: async (path) => (await loadSqliteDialect()).sqliteDialect(path),
    // Resolved when a Postgres, MySQL or MongoDB entry opens, so an application without its package
    // still builds; every such application lists the package as a production dependency.
    postgresDriver: () => import(["@relkit/postgres", "database"].join("/")),
    mysqlDriver: () => import(["@relkit/mysql", "database"].join("/")),
    mongoDriver: () => import(["@relkit/mongodb", "database"].join("/")),
    telemetry: databaseTelemetryOptions(),
    // In production an entry with replicas does not open without the key that signs the causal token.
    requireCausalSecret: environment === "production" && (process.env.RELKIT_CAUSAL_SECRET ?? "") === "",
  });
}

/**
 * The telemetry of a service of relkit/database: telemetry.database of defineApp, the runtime's
 * Effect instrumentation for the execution metrics, parameter types only in development-redacted
 * mode, and slow-query and repeated-statement records through the collector, linked to their trace.
 */
function databaseTelemetryOptions() {
  const settings = application?.telemetry?.database;
  return {
    ...(settings === undefined ? {} : { settings }),
    instrumentation: specializedInstrumentation,
    parameters: application?.telemetry?.redaction?.mode === "development-redacted",
    log: (record) => {
      const execution = currentExecutionContext();
      const fields = { ...record.fields };
      delete fields.traceId;
      delete fields.spanId;
      writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: record.level, component: "runtime.database", message: record.message, fields,
        ...(execution?.functionId === undefined ? {} : { functionId: execution.functionId }),
        ...(execution?.invocationId === undefined ? {} : { invocationId: execution.invocationId }),
        ...(record.fields.traceId === undefined ? {} : { traceId: record.fields.traceId }),
        ...(record.fields.spanId === undefined ? {} : { spanId: record.fields.spanId }),
        ...(execution?.requestId === undefined ? {} : { requestId: execution.requestId }),
        generationId, graphHash, source: "direct" }));
    },
  };
}

`;
