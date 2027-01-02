/** The compiler and generated server load an agent adapter's runtime only for agents that select it. */
import { expect, test } from "bun:test";

test("the generated server imports the AI SDK runtime only for agents that select it", async () => {
  const { serverAgentSource } =
    await import("../../packages/cli/src/commands/build-server-agents.ts");
  const agent = (runtime?: { integrationId: string; adapterId: string }) =>
    ({ kind: "agent", id: "a", ...(runtime === undefined ? {} : { runtime }) }) as never;
  const langchainOnly = serverAgentSource({
    nodes: [agent({ integrationId: "langchain", adapterId: "langchain" })],
  } as never);
  expect(langchainOnly.imports).toContain("@relkit/langchain/runtime");
  expect(langchainOnly.imports).not.toContain("ai-sdk");
  const mixed = serverAgentSource({
    nodes: [agent({ integrationId: "ai-sdk", adapterId: "ai-sdk" })],
  } as never);
  expect(mixed.imports).toContain("@relkit/ai-sdk/runtime");
  expect(mixed.imports).not.toContain("@relkit/langchain/runtime");
});

test("runtime requirements select the AI SDK integration only for its agents", async () => {
  const { graphIntegrationRequirements } =
    await import("../../packages/cli/src/compiler/runtime-integration-requirements.ts");
  const graph = (integrationId: string) => ({
    nodes: [{ kind: "agent", id: "a", runtime: { integrationId, adapterId: integrationId } }],
    edges: [],
  });
  expect(
    graphIntegrationRequirements(graph("langchain")).map((entry) => entry.integrationId),
  ).toEqual(["langchain"]);
  expect(graphIntegrationRequirements(graph("ai-sdk")).map((entry) => entry.integrationId)).toEqual(
    ["ai-sdk"],
  );
});

test("every member the generated server reads from an adapter's runtime entry exists", async () => {
  const { serverAgentSource } =
    await import("../../packages/cli/src/commands/build-server-agents.ts");
  const source = serverAgentSource({
    nodes: [{ kind: "agent", id: "a", runtime: { integrationId: "ai-sdk", adapterId: "ai-sdk" } }],
  } as never);
  const code = [source.imports, source.startup, source.registration, source.release].join("\n");
  const members = new Set(
    [...code.matchAll(/(?:\badapter|agentAdapters\[[^\]]+\])\.(\w+)/g)].map((match) => match[1]!),
  );
  expect([...members].sort()).toEqual([
    "assertAgentRuntimeDependencies",
    "invokeAgentFunction",
    "releaseAgentPersistence",
  ]);
  expect(code).not.toMatch(/=\s*Object\.values\(agentAdapters\)/);
  const runtimes = [
    await import("../../integrations/packages/langchain/src/runtime.ts"),
    await import("../../integrations/packages/ai-sdk/src/runtime/index.ts"),
  ];
  for (const runtime of runtimes)
    for (const member of members)
      expect(typeof (runtime as Record<string, unknown>)[member]).toBe("function");
});

test("the engine target of an agent with a bucket backend accepts a resume reply", async () => {
  const { SERVER_AGENT_REGISTRATION_SOURCE } =
    await import("../../packages/cli/src/commands/build-server-registration.ts");
  const { s: z } = await import("../../packages/relkit/src/schema/index.ts");
  const { validate } = await import("../../packages/relkit/src/schema/index.ts");
  const agent = { input: z.object({ message: z.string() }), output: z.object({}), backend: {} };
  const executableManifest = { functions: {} as Record<string, unknown>, targets: {} as any };
  const bind = new Function(
    "plan",
    "runtimeManifest",
    "executableManifest",
    "createGeneratedAgentFunction",
    `${SERVER_AGENT_REGISTRATION_SOURCE}\nbindAgents(executableManifest);`,
  );
  bind(
    { agents: [{ id: "deep", backendBucketId: "workspace" }] },
    { agents: { deep: agent } },
    executableManifest,
    (_id: string, handler: unknown) => handler,
  );
  const target = executableManifest.targets["relkit.agent.deep.invoke"];
  // A DeepAgents reply is not the agent's input; the resume admission has already validated it.
  const reply = { decisions: [{ type: "approve" }] };
  expect(await validate(target.input, reply)).toEqual({ value: reply });
  expect(target.output).toBe(agent.output);
});

test("a reload binds the agents of the new manifest before it builds the registry", async () => {
  const { SERVER_AGENT_REGISTRATION_SOURCE } =
    await import("../../packages/cli/src/commands/build-server-registration.ts");
  const { serverApplicationSource } =
    await import("../../packages/cli/src/commands/build-server-application.ts");
  const source = serverApplicationSource({ agentSource: { startup: "" } } as never);
  const createGeneration = /createGeneration: (\(.*?\n {2}\}),\n/su.exec(source)?.[1];
  const reload = new Function(
    "plan",
    "runtimeManifest",
    "createGeneratedAgentFunction",
    "createFunctionRegistry",
    "createContextResolver",
    `${SERVER_AGENT_REGISTRATION_SOURCE}\nreturn ${createGeneration};`,
  )(
    { agents: [{ id: "deep" }] },
    { agents: { deep: {} } },
    (_id: string, handler: unknown) => handler,
    (_graph: object, manifest: { functions: object }) => ({ ...manifest.functions }),
    () => ({}),
  ) as (graph: object, manifest: object) => { registry: Record<string, unknown> };
  const unbound = () => undefined;
  const manifest = { functions: { "relkit.agent.deep.invoke": unbound }, targets: {} };

  const { registry } = reload({}, manifest);
  expect(registry["relkit.agent.deep.invoke"]).toBeFunction();
  expect(registry["relkit.agent.deep.invoke"]).not.toBe(unbound);
  // The swap copies the functions of this manifest into the running one.
  expect(manifest.functions["relkit.agent.deep.invoke"]).toBe(
    registry["relkit.agent.deep.invoke"] as typeof unbound,
  );
});
