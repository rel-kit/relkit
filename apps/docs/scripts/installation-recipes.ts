/**
 * Selects the packages/capabilities taught by each install fragment. Versions,
 * SDK sections and repairs come from their existing owners, so neighboring
 * optional capabilities cannot enter a recipe through a broad example manifest.
 */
import type { InstallationRecipe } from "./installation-catalog.types.js";

const nativeAgent = { name: "@relkit/langchain", capabilities: ["agent-execution"] } as const;
// Channels and agent threads use a Redis `cache` entry.
const agentState = { name: "@relkit/redis" } as const;
const client = { name: "@relkit/client", peers: [] } as const;
// LangChain installs its own newer langsmith; relkit check reads the application's copy.
const langsmithNote =
  "Without `langsmith`, `relkit check` warns that the copy LangChain pulls in is untested.";

export const installationRecipes = {
  // A sqlite() entry needs no package beyond relkit; a postgres() entry needs its package.
  database: { title: "Postgres database", selections: [{ name: "@relkit/postgres" }] },
  auth: {
    title: "Better Auth backend",
    selections: [{ name: "@relkit/better-auth", capabilities: ["better-auth"] }],
  },
  "auth-client": {
    title: "Native Better Auth browser client",
    selections: [
      { name: "@relkit/better-auth", capabilities: ["better-auth"], includeOwner: false },
    ],
  },
  agent: { title: "Native agent", selections: [nativeAgent, agentState], note: langsmithNote },
  "ai-sdk-agent": {
    title: "AI SDK agent",
    selections: [
      { name: "@relkit/ai-sdk", capabilities: ["agent-execution", "model"] },
      agentState,
    ],
  },
  "deep-agent": {
    title: "Native deep agent",
    selections: [
      { name: "@relkit/langchain", capabilities: ["agent-execution", "agent-deep"] },
      agentState,
    ],
    note: langsmithNote,
  },
  // The authoring API and the CLI an existing Bun project adds before it has a relkit.config.ts.
  core: {
    title: "RelKit in an existing project",
    selections: [{ name: "relkit" }, { name: "@relkit/cli", section: "devDependencies" }],
  },
  mcp: {
    title: "Tool-only MCP",
    selections: [{ name: "relkit", capabilities: ["mcp"], includeOwner: false }],
  },
  "ag-ui": {
    title: "AG-UI transport",
    selections: [{ name: "relkit", capabilities: ["ag-ui"], includeOwner: false }],
  },
  scalar: {
    title: "Scalar UI",
    selections: [{ name: "relkit", capabilities: ["scalar"], includeOwner: false }],
  },
  client: { title: "Framework-independent client", selections: [client] },
  "client-query": {
    title: "TanStack Query client",
    selections: [
      { ...client, peers: [...client.peers, "@orpc/tanstack-query", "@tanstack/query-core"] },
    ],
  },
  "client-react": {
    title: "React client",
    selections: [
      {
        ...client,
        peers: [
          ...client.peers,
          "@orpc/tanstack-query",
          "@tanstack/query-core",
          "@tanstack/react-query",
          "react",
        ],
      },
    ],
  },
  "auth-react": {
    title: "Better Auth React client",
    selections: [client, { name: "@relkit/better-auth", peers: ["react"] }],
  },
  "client-cli": {
    title: "Frontend contract tooling",
    selections: [{ name: "@relkit/cli", section: "devDependencies" }],
  },
  testing: {
    title: "Generic test harness",
    selections: [{ name: "@relkit/testing", section: "devDependencies" }],
  },
  redis: {
    title: "Redis cache",
    selections: [{ name: "@relkit/redis" }],
  },
  postgres: {
    title: "Postgres jobs, events and schedules",
    selections: [{ name: "@relkit/postgres" }],
  },
  mysql: { title: "MySQL database", selections: [{ name: "@relkit/mysql" }] },
  mongodb: { title: "MongoDB database", selections: [{ name: "@relkit/mongodb" }] },
  s3: {
    title: "S3-compatible bucket",
    selections: [{ name: "@relkit/s3" }],
  },
  resend: { title: "Resend emails", selections: [{ name: "@relkit/resend" }] },
  usesend: { title: "useSend emails", selections: [{ name: "@relkit/usesend" }] },
  ses: { title: "Amazon SES emails", selections: [{ name: "@relkit/ses" }] },
  fcm: { title: "Firebase pushes", selections: [{ name: "@relkit/fcm" }] },
  "fcm-client": {
    title: "Firebase pushes in the browser",
    selections: [{ name: "@relkit/fcm", peers: ["firebase"] }],
  },
  onesignal: { title: "OneSignal pushes", selections: [{ name: "@relkit/onesignal" }] },
  inngest: {
    title: "Inngest jobs",
    selections: [{ name: "@relkit/inngest", capabilities: ["job"] }],
  },
  trigger: {
    title: "Trigger jobs",
    selections: [{ name: "@relkit/trigger", capabilities: ["job"] }],
  },
  otlp: { title: "OTLP export", selections: [{ name: "@relkit/otlp" }] },
  sentry: {
    title: "Sentry export",
    // The exporter loads @sentry/bun on Bun and @sentry/node on Node, so a block installs one.
    selections: [{ name: "@relkit/sentry", capabilities: ["telemetry"], omit: ["@sentry/node"] }],
    note: "On Node, install `@sentry/node` at the same version instead of `@sentry/bun`.",
  },
  inspector: {
    title: "Standalone Inspector",
    selections: [{ name: "@relkit/inspector" }],
    global: true,
  },
} as const satisfies Readonly<Record<string, InstallationRecipe>>;
