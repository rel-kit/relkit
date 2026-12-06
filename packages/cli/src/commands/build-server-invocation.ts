/** Pure invocation/auth wiring; physical completion is tracked by the typed runtime owner. */
export const SERVER_INVOCATION_SOURCE = `
function jobsRuntimeForInvocation() {
  const preferred = (plan.jobs ?? []).find((job) => job.default === true) ?? (plan.jobs ?? [])[0];
  return preferred === undefined ? undefined : nativeJobsRuntimes.get(preferred.profile);
}

/** Binds the jobs runtime a job's or task's own \`trigger\` submits through. */
function inJobsRuntime(run) {
  const jobsRuntime = jobsRuntimeForInvocation();
  return jobsRuntime === undefined ? run() : runInJobsRuntime(jobsRuntime, run);
}

async function invokeHttp(request) {
  const providerRegistry = await providerStartup;
  if (providerRegistry === undefined) throw new Error("Provider registry unavailable.");
  const target = request.target ?? targetFor(request.functionId);
  let invocationSpanId;
  // Handle calls run as system unless relkit.as(session) supplied a user; others use the session.
  const callerAuth = request.auth ?? authRequestStorage.getStore();
  const principal = request.principal ?? (request.source === "system" || callerAuth === undefined
    ? undefined
    : sessionPrincipalSource(() => callerAuth.getSession(), authRuntime?.resolveAccess));
  const execute = () => {
    const run = () => withDatabaseSessions(request, () => invoke({
      input: request.input,
      source: request.source ?? "http",
      registry,
      env: values,
      functionId: request.functionId,
      ...(target === undefined ? {} : { target }),
      ...(request.signal === undefined
        ? { signal: shutdownController.signal }
        : { signal: AbortSignal.any([request.signal, shutdownController.signal]) }),
      ...(request.traceId === undefined ? {} : { traceId: request.traceId }),
      ...(request.correlationId === undefined ? {} : { correlationId: request.correlationId }),
      // An event reaction continues the request that published it and links to its span.
      ...(request.originRequestId === undefined ? {} : { originRequestId: request.originRequestId }),
      ...(request.links === undefined ? {} : { links: request.links }),
      ...(request.timeoutMs === undefined ? {} : { timeoutMs: request.timeoutMs }),
      clients: createDependencySources(providerRegistry),
      serviceId: graph.nodes.find((node) => node.kind === "function" && node.id === request.functionId)?.domainId,
      ...(request.parent === undefined ? {} : { parent: request.parent }),
      ...(principal === undefined ? {} : { principal }),
      ...(request.inputSchema === undefined ? {} : { inputSchema: request.inputSchema }),
      ...(request.outputSchema === undefined ? {} : { outputSchema: request.outputSchema }),
      ...(request.errors === undefined ? {} : { errors: request.errors }),
      ...(request.toolHooks === undefined ? {} : { toolHooks: request.toolHooks }),
      ...(request.trigger === undefined ? {} : { trigger: request.trigger }),
      ...(request.progressSink === undefined ? {} : { progressSink: request.progressSink }),
      hooks: { observability: telemetry,
        onSpanStart: (span) => { invocationSpanId = span.spanId; },
        onObservedEdge: recordObservedEdge,
        context: (context) => invocationContext(context, invocationSpanId),
        onCompletion: (event) => settleNestedDatabaseCall(event),
      },
    }));
    return inJobsRuntime(run);
  };
  const task = request.auth === undefined
    ? execute()
    : authRequestStorage.run(request.auth, execute);
  const result = await runtimeOwner.track(task);
  return request.auth === undefined ? result : retainStreamAuth(result, request.auth);
}

/** Preserves admitted request authority on lazy native iterator operations.
 * @param result - Original scalar or single-consumer iterable returned by invocation.
 * @param auth - Native request authentication captured before HTTP invocation returns.
 * @returns The unchanged scalar or a protocol adapter retaining original pulls and cleanup.
 */
function retainStreamAuth(result, auth) {
  if (result === null || typeof result !== "object" || typeof result[Symbol.asyncIterator] !== "function") return result;
  return {
    [Symbol.asyncIterator]() {
      const iterator = authRequestStorage.run(auth, () => result[Symbol.asyncIterator]());
      return {
        next: (...args) => authRequestStorage.run(auth, () => iterator.next(...args)),
        ...(iterator.return === undefined ? {} : {
          return: (...args) => authRequestStorage.run(auth, () => iterator.return(...args)),
        }),
        ...(iterator.throw === undefined ? {} : {
          throw: (...args) => authRequestStorage.run(auth, () => iterator.throw(...args)),
        }),
        [Symbol.asyncIterator]() { return this; },
      };
    },
  };
}

async function invocationContext({ invocation, signal, env, time }, spanId) {
  const write = (level, message, fields = {}) => {
    const execution = currentExecutionContext();
    const record = telemetry.collect({ version: 2, signal: "log", timestamp: time.now().toISOString(), level, component: invocation.functionId, message, fields, functionId: invocation.functionId, serviceId: invocation.serviceId, invocationId: invocation.id, traceId: invocation.traceId,
      spanId: execution?.span.spanId ?? spanId, requestId: execution?.requestId,
      originRequestId: execution?.originRequestId, correlationId: execution?.correlationId ?? invocation.correlationId,
      generationId, graphHash, source: invocation.source });
    writeRuntimeLog(record);
  };
  const logger = (level) => (message, fields) => write(level, message, fields);
  const activeAuth = authRequestStorage.getStore();
  const auth = Object.freeze({ getSession: () => activeAuth?.getSession() ?? Promise.resolve(null) });
  const log = Object.freeze({ trace: logger("trace"), debug: logger("debug"), info: logger("info"), warn: logger("warn"), error: logger("error") });
  const resolved = await contextResolver.resolve({ signal, log });
  const sessions = invocationDatabaseSessions(invocation.id, invocation.parentId);
  const database = databaseStartup === undefined
    ? Object.freeze({})
    : sessions !== undefined && databaseNode.capability.entities !== undefined
      ? sessions.database(databaseNode.id)
      : (await databaseStartup).context;
  const databases = await activeDatabases(sessions);
  return { invocation, signal, env, time, auth, log, trace: publicTrace, database, databases, ...resolved };
}

/** Builds the application's runtime handle once providers and the database are ready. */
function relkitHandle() {
  relkitHandle.promise ??= (async () => {
    const providerRegistry = await providerStartup;
    if (providerRegistry === undefined) throw new Error("Provider registry unavailable.");
    const database = databaseStartup === undefined ? undefined : (await databaseStartup).context;
    const refs = (kind, nodes) => Object.fromEntries((nodes ?? []).map((node) => [node.id, { ref: { kind, id: node.id } }]));
    return createRuntimeHandle({
      services: runtimeManifest.services ?? {},
      invoke: (functionId, input, call) => invokeHttp({ functionId, input, source: "system", ...(call?.principal === undefined ? {} : { principal: call.principal }) }),
      ...(authRuntime?.resolveAccess === undefined ? {} : { resolveAccess: authRuntime.resolveAccess }),
      descriptors: { channels: runtimeManifest.channels ?? {}, agents: runtimeManifest.agents ?? {}, cache: refs("cache", plan.caches), buckets: refs("bucket", plan.buckets) },
      sources: createDependencySources(providerRegistry),
      ...(database === undefined ? {} : { database }),
      databases: await activeDatabases(),
    });
  })();
  return relkitHandle.promise;
}

/** Every database service's context keyed by service ID, for ctx.databases and the handle; a
 * service of relkit/database is bound to the invocation's session when there is one. */
async function activeDatabases(sessions) {
  const bound = (id, active) => [id, sessions !== undefined && active.bind !== undefined ? sessions.database(id) : active.context];
  const entries = await Promise.all([
    ...(databaseNode === undefined ? [] : [databaseStartup.then((active) => bound(databaseNode.id, active))]),
    ...otherDatabaseStartups.map(([id, startup]) => startup.then((active) => bound(id, active))),
  ]);
  return Object.freeze(Object.fromEntries(entries));
}

function createDatabaseRegistration(node, services, env) {
  if (node === undefined) return undefined;
  const service = services?.[node.id];
  if (service === undefined) return Promise.reject(new Error("Database service is unavailable."));
  if (node.capability.entities !== undefined) return openRelkitDatabase(node, service);
  // A service without a client opens from its database entry, with the entry's variables.
  // The provider startup reports a missing or shared store; the service only stays closed.
  if (storeError !== undefined) return Promise.reject(storeError);
  let connection;
  try {
    connection = node.capability.opensFrom === "database" ? databaseEntryConnection(application, node.capability.connection, storeValues) : undefined;
  } catch (error) {
    return Promise.reject(error);
  }
  return activateDrizzleService(service, env, { instrumentation: specializedInstrumentation, ...(connection === undefined ? {} : { connection }) });
}

function createBetterAuthRegistration(node, services, database) {
  if (node === undefined) return undefined;
  const service = services?.[node.id];
  if (service === undefined) return Promise.reject(new Error("Better Auth service is unavailable."));
  // An instance that brings its own database needs no database service.
  if (node.capability.database === "custom") return activateBetterAuthService(service, undefined, node.capability.basePath);
  if (database === undefined) return Promise.reject(new Error("Better Auth requires a database service."));
  // On relkit/database, each auth call runs on the running invocation's session (joining its
  // transaction), and a request to the auth mount on a session of its own.
  return database.then((active) => activateBetterAuthService(service, active.bind === undefined
    ? active
    : relkitAuthDatabase(() => heldSendsInvocation()?.database(databaseNode.id) ?? active.context), node.capability.basePath));
}

function createAuthRegistration(node, authStartup) {
  if (node === undefined || authStartup === undefined) return undefined;
  return createHttpAuthRuntime({
    getOpenApiDocument: async () => generateBetterAuthOpenApi(await authStartup, specializedInstrumentation),
    resolveAccess: async (session) => resolveBetterAuthAccess(await authStartup, session),
    getSession: async (headers) => {
      const auth = await authStartup;
      return (await auth.api.getSession({ headers })) ?? null;
    },
  });
}

`;
