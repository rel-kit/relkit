/** The Core coverage table; see `scripts/maturity-coverage.ts` for what a row means. */
import * as files from "./maturity-coverage-files.js";
import type { FeatureCoverage } from "./maturity-coverage.types.js";

const { core, tool, api, relkit, app, everywhere } = files;
const { NODE_CREATION, LOCAL, LOCAL_REALTIME, REDIS, POSTGRES, S3, AGENT_CONFORMANCE } = files;
const NODE_24_IMAGE = "The generated Node image is Node 24 (packages/cli build-container.ts).";
/** Deploy targets whose cloud newcomer test is removed; their rows go with the targets. */
const NEWCOMER_TEST_REMOVED = "Its newcomer deploy test is removed with the cloud workflows.";

/** Coverage by the feature's name in the maturity table. */
export const CORE_COVERAGE: Readonly<Record<string, FeatureCoverage>> = {
  "Application model and compiler": {
    kind: "runtime",
    tests: everywhere(api("hello"), core("schemas"), core("env-config")),
    paths: ["packages/app/", "packages/cli/src/compiler/", "templates/default/v1/api/"],
  },
  Functions: {
    kind: "runtime",
    tests: everywhere(api("orders"), core("env-config")),
    paths: [...relkit("functions"), ...app("services/greeting")],
  },
  Services: {
    kind: "runtime",
    tests: everywhere(api("orders"), core("events")),
    paths: [...relkit("services"), ...app("services/orders")],
  },
  Routes: {
    kind: "runtime",
    tests: everywhere(api("echo"), "packages/relkit/tests/runtime/runtime-adapters.test.ts"),
    paths: [...relkit("routes", "runtime", "runtime-hono"), ...app("routes")],
  },
  Schemas: {
    kind: "runtime",
    tests: everywhere(core("schemas")),
    paths: [...relkit("schema", "openapi"), core("schemas")],
  },
  "Env and config": {
    kind: "runtime",
    tests: everywhere(core("env-config")),
    paths: [...relkit("config"), core("env-config")],
  },
  Events: {
    kind: "runtime",
    tests: everywhere(core("events"), LOCAL, POSTGRES),
    paths: [
      ...relkit("events", "providers-local/events"),
      ...app("services/orders", "services/notifications"),
      core("events"),
    ],
  },
  "Jobs with local and Postgres backends, schedules with Postgres": {
    kind: "runtime",
    tests: everywhere(core("jobs"), core("schedules"), LOCAL, POSTGRES),
    paths: [
      ...relkit("jobs", "providers-local", "local-service"),
      ...app("services/reports"),
      "integrations/packages/local/",
      core("jobs"),
      core("schedules"),
      LOCAL,
    ],
  },
  "Postgres durable backend": {
    kind: "provider",
    tests: everywhere(POSTGRES, core("schedules")),
    paths: ["integrations/packages/postgres/", core("schedules")],
  },
  Cache: {
    kind: "runtime",
    tests: everywhere(core("cache"), REDIS, LOCAL),
    paths: [
      ...relkit("cache"),
      ...app("services/catalog"),
      "integrations/packages/redis/",
      core("cache"),
    ],
  },
  Buckets: {
    kind: "runtime",
    tests: everywhere(core("buckets"), S3, LOCAL),
    paths: [
      ...relkit("buckets", "providers-local/buckets"),
      ...app("services/documents"),
      "integrations/packages/s3/",
      core("buckets"),
    ],
  },
  Drizzle: {
    kind: "runtime",
    tests: everywhere(
      core("better-auth"),
      "packages/drizzle/tests/conformance/sqlite-conformance.mjs",
    ),
    paths: ["packages/drizzle/", ...relkit("database"), ...app("services/database")],
  },
  "Better Auth": {
    kind: "runtime",
    tests: everywhere(core("better-auth")),
    paths: [
      "packages/better-auth/",
      ...app("services/auth", "services/account"),
      core("better-auth"),
    ],
  },
  "Built-in telemetry": {
    kind: "runtime",
    tests: everywhere(core("telemetry")),
    paths: [...relkit("observability"), ...app("services/totals"), core("telemetry")],
  },
  "Typed client": {
    kind: "tool",
    tests: everywhere(
      tool("imports"),
      core("agents"),
      "packages/client/tests/realtime/session.test.ts",
    ),
    suites: ["client-realtime", "runtime-rpc-realtime"],
    paths: ["packages/client/", tool("imports"), "tests/core-app/tests/rpc.ts"],
  },
  Testing: {
    kind: "tool",
    tests: everywhere(tool("imports"), tool("test-application")),
    paths: ["packages/testing/", tool("imports"), tool("test-application")],
  },
  CLI: {
    kind: "tool",
    tests: {
      bun: [tool("create"), tool("relkit-mcp")],
      node22: [NODE_CREATION, tool("create"), tool("relkit-mcp")],
      node24: [NODE_CREATION, tool("create"), tool("relkit-mcp")],
    },
    paths: [
      "packages/cli/",
      "packages/create-relkit/",
      "packages/relkit/src/launcher/",
      "tests/core-app/tools/",
    ],
  },
  Inspector: {
    kind: "tool",
    tests: {
      bun: ["tests/container/standalone-inspector.test.ts"],
      node22: [NODE_CREATION],
      node24: [NODE_CREATION],
    },
    paths: ["packages/inspector/", "apps/inspector/", ...relkit("inspector-api")],
  },
  "relkit mcp": {
    kind: "tool",
    tests: everywhere(tool("relkit-mcp")),
    paths: ["packages/cli/src/commands/mcp", tool("relkit-mcp")],
  },
  "Agent declarations and tools": {
    kind: "runtime",
    tests: everywhere(core("agents"), "packages/relkit/tests/agents/agent-telemetry.test.ts"),
    suites: ["relkit-agents", "runtime-rpc-agents"],
    paths: [...relkit("agents", "tools"), ...app("services/assistant"), core("agents")],
  },
  "Bun and Node LTS runtimes": {
    kind: "runtime",
    tests: everywhere("packages/relkit/tests/runtime/runtime-adapters.test.ts", core("events")),
    paths: relkit("runtime"),
  },
  "Integration catalog": {
    kind: "tool",
    tests: {
      bun: [tool("create")],
      node22: [NODE_CREATION, tool("create")],
      node24: [NODE_CREATION, tool("create")],
    },
    paths: ["packages/create-relkit/", tool("create")],
  },
  "Provider and adapter contract": {
    kind: "provider",
    tests: everywhere(LOCAL, LOCAL_REALTIME, POSTGRES, REDIS, S3, ...AGENT_CONFORMANCE),
    paths: [...relkit("provider"), "packages/testing/"],
  },
  Realtime: {
    kind: "runtime",
    tests: everywhere(core("realtime"), LOCAL_REALTIME, REDIS),
    suites: ["relkit-realtime", "client-realtime", "runtime-rpc-realtime"],
    paths: [
      ...relkit("realtime", "providers-local/realtime"),
      ...app("services/announcements"),
      "packages/client/src/react/",
      "tests/runtime-rpc/runtime-hono/realtime-",
      core("realtime"),
    ],
  },
  "Agent adapters (LangChain, DeepAgents and AI SDK)": {
    kind: "provider",
    tests: everywhere(...AGENT_CONFORMANCE, core("agents")),
    suites: ["agent-adapters", "relkit-agents", "runtime-rpc-agents"],
    paths: [
      ...relkit("agent-adapters"),
      "integrations/packages/langchain/",
      "integrations/packages/ai-sdk/",
      "tests/runtime-rpc/runtime-hono/agent-",
      "tests/runtime-rpc/runtime-hono/deepagent-",
    ],
  },
  "Graph workflows": {
    kind: "runtime",
    tests: everywhere(core("agents"), "tests/runtime-rpc/runtime-hono/graph-resume-rpc.test.ts"),
    suites: ["runtime-rpc-agents", "agent-restart"],
    paths: [
      "integrations/packages/langchain/",
      "tests/runtime-rpc/runtime-hono/graph-",
      "tests/restart/agent-graph",
    ],
  },
  "Docker deploy": {
    kind: "deploy",
    tests: {
      bun: ["tests/container/image.test.ts"],
      node22: { notOffered: NODE_24_IMAGE },
      node24: ["tests/container/image.test.ts"],
    },
    paths: ["integrations/packages/docker/", ...relkit("deploy"), "tests/container/"],
  },
  "Railway deploy": {
    kind: "deploy",
    tests: {
      bun: { notOffered: NEWCOMER_TEST_REMOVED },
      node22: { notOffered: NODE_24_IMAGE },
      node24: { notOffered: NEWCOMER_TEST_REMOVED },
    },
    paths: ["packages/cli/src/commands/deploy-"],
  },
  "Vercel deploy": {
    kind: "deploy",
    tests: {
      bun: {
        notOffered: "Vercel functions run Node; the target offers node only (deploy-targets.ts).",
      },
      node22: {
        notOffered: "RelKit does not choose the Node version; Vercel serves its project default.",
      },
      node24: { notOffered: NEWCOMER_TEST_REMOVED },
    },
    paths: ["packages/cli/src/commands/deploy-"],
  },
};
