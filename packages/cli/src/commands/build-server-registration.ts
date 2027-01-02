/**
 * Emits request-context registration shared by all servers and a separate optional
 * agent fragment. The source owner selects the latter only for declared agents;
 * generated calls retain per-request context and typed runtime resource ownership.
 */
export const SERVER_REGISTRATION_SOURCE = `
function resolveClientIdentityRegistration(request, session) {
  const userId = session?.user?.id;
  const sessionId = session?.session?.id;
  if (typeof userId === "string" && typeof sessionId === "string") return {
    identityScope: runtimeDigest("identity:" + userId),
    sessionEpoch: runtimeDigest("session:" + sessionId + ":" + String(session.session.updatedAt ?? "")),
  };
  let visitor = cookieValue(request, "relkit_visitor");
  let csrf = cookieValue(request, "relkit_csrf");
  const setCookies = [];
  const secure = environment === "production" ? "; Secure" : "";
  if (visitor === undefined) {
    visitor = crypto.randomUUID();
    setCookies.push("relkit_visitor=" + visitor + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000" + secure);
  }
  if (csrf === undefined) {
    csrf = crypto.randomUUID();
    setCookies.push("relkit_csrf=" + csrf + "; Path=/; SameSite=Lax; Max-Age=2592000" + secure);
  }
  return { identityScope: runtimeDigest("visitor:" + visitor), sessionEpoch: runtimeDigest("visitor-session:" + visitor), setCookies };
}
function transportSecurityRegistration() {
  const configured = process.env.RELKIT_ALLOWED_ORIGINS;
  const allowedOrigins = configured === undefined
    ? []
    : configured.split(",").map((value) => value.trim()).filter(Boolean);
  return { allowedOrigins, trustedService: trustedServiceCall, validateCsrf: (request, token) => cookieValue(request, "relkit_csrf") === token };
}
function trustedServiceCall(request) {
  if (request.headers.get("origin") !== null) return false;
  if (environment !== "production") return true;
  // Production: a webhook or another server, which sends no cookie. A WebSocket needs its Origin.
  return request.headers.get("cookie") === null && request.headers.get("upgrade")?.toLowerCase() !== "websocket";
}
function cookieValue(request, name) {
  const match = request.headers.get("cookie")?.split(";").map((value) => value.trim()).find((value) => value.startsWith(name + "="));
  return match === undefined ? undefined : decodeURIComponent(match.slice(name.length + 1));
}
function runtimeDigest(value) {
  return "sha256:" + createHash("sha256").update(value).digest("hex");
}
function routeMiddlewareContext({ middlewareId, signal, request, auth }) {
  const time = Object.freeze({
    now: () => new Date(),
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  });
  const write = (level, message, fields = {}) => {
    const execution = currentExecutionContext();
    const record = telemetry.collect({
      version: 2, signal: "log", timestamp: time.now().toISOString(),
      level, component: middlewareId, message, fields,
      requestId: execution?.requestId, originRequestId: execution?.originRequestId,
      traceId: execution?.span.traceId, spanId: execution?.span.spanId,
      invocationId: execution?.invocationId, correlationId: execution?.correlationId,
    });
    writeRuntimeLog(record);
  };
  const logger = (level) => (message, fields) => write(level, message, fields);
  return {
    signal,
    env: values,
    auth: auth ?? Object.freeze({ getSession: () => Promise.resolve(null) }),
    time,
    trace: publicTrace,
    log: Object.freeze({
      trace: logger("trace"), debug: logger("debug"), info: logger("info"),
      warn: logger("warn"), error: logger("error"),
    }),
  };
}
`;

/** Agent invocation/persistence wiring included only when the graph needs it. */
export const SERVER_AGENT_REGISTRATION_SOURCE = `
function agentIntegration(node) {
  return node.runtime?.integrationId ?? "langchain";
}
function agentsOf(integrationId) {
  return plan.agents
    .filter((node) => agentIntegration(node) === integrationId)
    .map((node) => runtimeManifest.agents?.[node.id])
    .filter((agent) => agent !== undefined);
}
// Startup binds the executable manifest, and a reload of \`relkit dev\` the manifest it imported.
function bindAgents(manifest) {
  // The adapter validates a new run's input and the resume admission validates a reply, so the
  // engine target of an agent accepts either; the agent's input schema refused every resume.
  // Declared here, not at module level: the generated server calls bindAgents before later consts.
  const agentTargetInput = Object.freeze({
    "~standard": Object.freeze({ version: 1, vendor: "relkit", validate: (value) => ({ value }) }),
  });
  for (const node of plan.agents) {
    const agent = runtimeManifest.agents?.[node.id];
    if (agent === undefined) throw new Error(\`Agent descriptor "\${node.id}" is unavailable.\`);
    const functionId = \`relkit.agent.\${node.id}.invoke\`;
    const handler = createGeneratedAgentFunction(
      node.id,
      (input, context) => invokeBoundAgent(node, agent, input, context),
    );
    manifest.functions[functionId] = handler;
    if (node.backendBucketId !== undefined) {
      manifest.targets[functionId] = {
        id: functionId,
        input: agentTargetInput,
        output: agent.output,
        handler,
        dependencies: { buckets: { backend: agent.backend } },
      };
    }
  }
}
async function invokeBoundAgent(node, agent, input, context) {
  let modelRegistry;
  if (node.execution !== "graph" && node.modelSource !== "native") {
    const providerRegistry = await providerStartup;
    if (providerRegistry === undefined) throw new Error("Provider registry unavailable.");
    modelRegistry = provider(providerRegistry, "model", node.profile);
    if (modelRegistry === undefined) throw new Error("Model provider registry unavailable.");
  }
  const trigger = context.trigger?.kind === "agent-run" ? context.trigger : undefined;
  const invokeAgent = agentAdapters[agentIntegration(node)].invokeAgentFunction;
  return invokeAgent({
    agent, input, ...(modelRegistry === undefined ? {} : { modelRegistry }), tools: runtimeManifest.tools ?? {},
    environment: values,
    engine: { invoke: (request) => invokeHttp({ ...request, progressSink: request.progressSink ?? trigger?.progressSink }) },
    invocationId: context.invocation.id, traceId: context.invocation.traceId, signal: context.signal,
    ...(typeof trigger?.approval === "function"
      ? { approval: trigger.approval }
      : {}),
    ...(Array.isArray(trigger?.messages) ? { messages: trigger.messages } : {}),
    ...(typeof trigger?.steering?.drain === "function" ? { steering: trigger.steering } : {}),
    ...(typeof trigger?.contentSink?.emitOutput === "function" ? { contentSink: trigger.contentSink } : {}),
    ...(typeof trigger?.threadId === "string" ? { threadId: trigger.threadId } : {}),
    ...(node.backendBucketId === undefined
      ? {}
      : { bucketBackend: context.buckets.backend }),
    ...(trigger?.resume === true ? { resume: true } : {}),
    timeoutMs: agent.limits.timeoutMs,
    hooks: { observability: telemetry },
  });
}
`;
