import { SERVER_RUNTIME_SUPPORT_SOURCE } from "./build-server-runtime-support.js";
/** Pure provider/task adapters; the typed host owns serial worker polling and draining. */
export const SERVER_RUNTIME_SOURCE = `
const deferredIntegrityChecks = new Map();
async function verifyDeferredFunction(functionId) {
  const existing = deferredIntegrityChecks.get(functionId);
  if (existing !== undefined) return existing;
  const verification = (async () => {
    const candidateRoot = new URL("../", import.meta.url);
    const routes = plan.httpTriggers.filter((route) => route.targetFunctionId === functionId).map((route) => route.id);
    const imports = JSON.parse(await readFile(new URL("imports.json", candidateRoot), "utf8"));
    const integrityBytes = await readFile(new URL("deferred-integrity.json", candidateRoot));
    const expectedIntegrityHash = process.env.RELKIT_DEFERRED_INTEGRITY_HASH;
    const actualIntegrityHash = "sha256:" + createHash("sha256").update(integrityBytes).digest("hex");
    if (expectedIntegrityHash === undefined || actualIntegrityHash !== expectedIntegrityHash)
      throw new Error("Deferred runtime integrity index verification failed.");
    const integrity = JSON.parse(integrityBytes.toString("utf8"));
    const members = new Set(imports.filter((entry) => routes.includes(entry.routeId)).flatMap((entry) => entry.members));
    for (const member of members) {
      const expected = integrity[member];
      if (expected === undefined) throw new Error("Deferred runtime integrity metadata is unavailable.");
      const bytes = await readFile(new URL(member, candidateRoot));
      const hash = "sha256:" + createHash("sha256").update(bytes).digest("hex");
      if (bytes.byteLength !== expected.bytes || hash !== expected.hash)
        throw new Error("Deferred runtime integrity verification failed.");
    }
  })();
  deferredIntegrityChecks.set(functionId, verification);
  return verification;
}
function targetFor(functionId) {
  const target = executableManifest.targets?.[functionId];
  return target !== null && typeof target === "object" && typeof target.handler === "function"
    ? target
    : undefined;
}
function createDependencySources(providerRegistry) {
  return {
    agents: Object.fromEntries(plan.agents.map((node) => [node.id, registry.get(\`relkit.agent.\${node.id}.invoke\`)])),
    // Each bucket node carries its declared limits; every bucket client built from these sources enforces them.
    buckets: Object.fromEntries(plan.buckets.map((node) => [node.id, bindBucketPolicy(provider(providerRegistry, "bucket", node.profile), node)])),
    cache: Object.fromEntries(plan.caches.map((node) => [node.id, provider(providerRegistry, "cache", node.profile)])),
    jobs: Object.fromEntries((plan.jobs ?? []).map((node) => [node.jobId ?? node.id, heldTrigger(jobTriggerSource(node), node.jobId ?? node.id)])),
    tasks: Object.fromEntries(Object.entries(runtimeManifest.tasks ?? {})),
    events: Object.fromEntries((plan.events ?? []).map((node) => [node.id, heldPublish(provider(providerRegistry, "event", node.profile), node.id)])),
  };
}

/** The database sessions of the running invocation, when it writes per invocation. */
function heldSendsInvocation() {
  return typeof databaseSessionStorage === "undefined" ? undefined : databaseSessionStorage.getStore()?.invocation;
}

/** Holds a publish made inside an invocation until its writes commit; it is dropped on rollback. */
function heldPublish(eventProvider, eventId) {
  if (eventProvider === undefined || typeof eventProvider.publish !== "function") return eventProvider;
  return { ...eventProvider, publish: (payload, options, context) => {
    const invocation = heldSendsInvocation();
    if (invocation === undefined) return eventProvider.publish(payload, options, context);
    const sameEntry = typeof eventProvider.prepare === "function" ? samePostgresEntry(eventProvider.profile) : undefined;
    if (sameEntry !== undefined) return publishInTransaction(invocation, sameEntry, eventProvider, eventId, payload, options, context);
    const instanceId = relkitDatabase.uuidv7();
    invocation.hold({ kind: "publish", id: instanceId, target: eventId, send: async () => { await eventProvider.publish(payload, options, context); } });
    return { accepted: true, instanceId };
  } };
}

/** The database service of the invocation that opened the Postgres entry the events run on. */
function samePostgresEntry(entry) {
  const activations = databaseSessionStorage.getStore()?.activations;
  if (activations === undefined) return undefined;
  for (const [id, activation] of activations) if (activation.dialect === "postgres" && activation.entry === entry) return id;
  return undefined;
}

/**
 * Writes a durable event through the invocation's transaction on the same Postgres entry, so its
 * consumers see it only after the commit and a rollback removes it; it is a write, so it opens the
 * transaction when no write has. Its in-process consumers run after the commit.
 */
async function publishInTransaction(invocation, databaseId, eventProvider, eventId, payload, options, context) {
  const { envelope, statement } = eventProvider.prepare(payload, options, context);
  await invocation.session(databaseId).port.write((em) => em.execute(statement.text, [...statement.parameters], "run"));
  invocation.hold({ kind: "publish", id: envelope.instanceId, target: eventId, send: async () => eventProvider.afterCommit(envelope) });
  return { accepted: true, ...envelope };
}

/**
 * Holds a job trigger made inside an invocation until its writes commit. The handler receives the
 * run id at once, a UUIDv7 that is also the job service's idempotency key; the handle's other
 * methods wait for the submission, and fail when a rollback dropped it.
 */
function heldTrigger(source, jobId) {
  if (source === undefined) return source;
  return { ...source, trigger: (input, options) => {
    const invocation = heldSendsInvocation();
    if (invocation === undefined) return source.trigger(input, options);
    const id = options?.idempotencyKey ?? relkitDatabase.uuidv7();
    let settle;
    const submitted = new Promise((resolve, reject) => { settle = { resolve, reject }; });
    submitted.catch(() => {});
    invocation.hold({ kind: "trigger", id, target: jobId,
      send: async () => { try { settle.resolve(await source.trigger(input, { ...options, idempotencyKey: id })); } catch (error) { settle.reject(error); throw error; } },
      dropped: () => settle.reject(new Error("The run " + id + " was not created: the invocation rolled back.")) });
    return Promise.resolve(new Proxy({ id }, { get: (target, key) => key in target ? target[key] : key === "then" ? undefined : (...args) => submitted.then((handle) => handle[key](...args)) }));
  } };
}

// A dependency and the manifest name a job by its authored id; a task-backed job's graph node id adds "job.".
function jobTriggerSource(node) {
  const descriptor = runtimeManifest.jobs?.[node.jobId ?? node.id];
  if (descriptor === undefined) return undefined;
  return {
    trigger: (input, options) => {
      const runtime = nativeJobsRuntimes.get(node.profile);
      if (runtime === undefined) throw new Error(\`Jobs service "\${node.profile}" is not running.\`);
      return submitJob(descriptor, input, options, runtime);
    },
  };
}

function taskDescriptors() {
  return Object.fromEntries(Object.entries(runtimeManifest.tasks ?? {}).filter((entry) => {
    const value = entry[1];
    return value !== null && typeof value === "object" && typeof value.handler === "function";
  }));
}

async function createNativeJobsRuntimes(providerRegistry) {
  const tasks = taskDescriptors();
  const executor = createTaskExecutor({
    tasks,
    registry,
    clients: createDependencySources(providerRegistry),
    env: values,
    context: (context) => invocationContext(context, undefined),
  });
  const runtimes = new Map();
  for (const job of plan.jobs ?? []) {
    if (runtimes.has(job.profile)) continue;
    const adapter = provider(providerRegistry, "job", job.profile);
    const runtime = createJobsRuntime({
      adapter,
      application: graph.appId,
      environment,
      scope: "default",
      service: job.profile,
      serviceGeneration: job.serviceGeneration ?? generationId,
      ...(nativeJobsManifest === undefined ? {} : { manifest: nativeJobsManifest }),
      tasks: Object.values(tasks),
      taskExecutor: executor,
    });
    await registerNativeJobWorker(runtime, (plan.jobs ?? []).filter((candidate) => candidate.profile === job.profile), tasks, executor);
    runtimes.set(job.profile, runtime);
  }
  return runtimes;
}

async function nativeJobStatus(runId) {
  for (const runtime of nativeJobsRuntimes.values()) {
    try { return await createJobsControls(runtime).get(runId); } catch {}
  }
  return undefined;
}

async function nativeJobControl(instanceId, action, reason) {
  for (const runtime of nativeJobsRuntimes.values()) {
    try {
      const controls = createJobsControls(runtime);
      return action === "retry"
        ? await controls.retry(instanceId, { operationId: crypto.randomUUID() })
        : await controls.cancel(instanceId, { operationId: crypto.randomUUID(), ...(reason === undefined ? {} : { reason }) });
    } catch {}
  }
  throw new Error("Native job run was not found");
}

async function startNativeJobWorker(runtimes) {
  if (runtimes.size === 0 || (process.env.RELKIT_WORKER_ROLE ?? "worker") === "api") return undefined;
  await runtimeOwner.worker("native-job-worker", async () => {
    await processNativeJobPass(runtimes);
  });
}

/** Leases and settles at most one attempt per jobs runtime; resolves the number that ran. */
async function processNativeJobPass(runtimes) {
  let ran = 0;
  for (const runtime of runtimes.values()) {
    const nativeWorker = runtime.adapter.worker;
    if (nativeWorker === undefined || runtime.taskExecutor === undefined) continue;
    const operation = runtime.operationContext({ signal: shutdownController.signal });
    const work = await nativeWorker.next(operation);
    if (work === undefined) continue;
    ran += 1;
    try {
      const output = await runInJobsRuntime(runtime, () => runtime.taskExecutor.execute(work.envelope, work.binding));
      await nativeWorker.complete(work.envelope.runId, output, operation);
    } catch (error) {
      if (work.binding.isSuspension?.(error) === true) {
        if (nativeWorker.suspend === undefined) throw new Error("Native worker cannot persist task continuation");
        await nativeWorker.suspend(work.envelope.runId, error, operation);
      } else {
        await nativeWorker.fail(work.envelope.runId, error, operation);
      }
    }
  }
  return ran;
}
${SERVER_RUNTIME_SUPPORT_SOURCE}
`;
