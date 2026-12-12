/**
 * Emits the email bindings of the generated server: each email's entry, provider and template, or
 * the local outbox under `.relkit/state/emails`. `relkit dev` routes every email to the outbox
 * unless it runs with `--send-emails`, which sets `RELKIT_SEND_EMAILS=1`. An application with no
 * email imports nothing of `relkit/emails/runtime`.
 */
import type { ApplicationGraph } from "relkit/graph";

/** Environment variable `relkit dev --send-emails` sets for the server. */
export const SEND_EMAILS_VARIABLE = "RELKIT_SEND_EMAILS";

/**
 * Whether the application defines an email.
 * @param graph - Compiled application graph.
 * @returns True when the graph has an email node.
 */
export function graphHasEmails(graph: ApplicationGraph): boolean {
  return graph.nodes.some((node) => node.kind === "email");
}

/**
 * The import of the email bindings, or a stand-in with no email.
 * @param graph - Compiled application graph.
 * @returns One line of generated source.
 */
export function serverEmailsImport(graph: ApplicationGraph): string {
  return graphHasEmails(graph)
    ? `import { createEmailBindings, createLocalEmailOutbox, ensureEmailEngine } from "relkit/emails/runtime";
import { missingEntryVariables } from "relkit/engine";`
    : "const createEmailBindings = undefined;\nconst ensureEmailEngine = undefined;";
}

/**
 * The Inspector's side of the emails: bindings through each email's entry for a test send, and the
 * local outbox of `relkit dev`. In the outbox the provider registry builds no email entry, so the
 * first test through an entry builds a registry of the email entries alone.
 */
const INSPECTOR_EMAILS_SOURCE = `var emailEntryServer;
var emailEntryRegistry;
var inspectorOutbox;
function emailEntryProvider(entry) {
  const current = async () => {
    emailEntryRegistry ??= createProviderRegistry({ generationId, graph: { ...graph, edges: graph.edges.filter((edge) => edge.kind === "uses-provider-profile" && graph.nodes.some((node) => node.kind === "email" && node.id === edge.from)) }, runtimeIntegrationModules, bindingValues: storeValues }).catch((error) => {
      emailEntryRegistry = undefined;
      throw error;
    });
    return provider(await emailEntryRegistry, "email", entry);
  };
  return { send: async (message, context) => (await current()).send(message, context) };
}
async function inspectorEmailBindings() {
  return emailSources(await providerStartup);
}
async function inspectorEntryBindings() {
  if (!emailsUseOutbox()) return inspectorEmailBindings();
  emailEntryServer ??= createEmailBindings({
    graph,
    templates: runtimeManifest.templates?.emails ?? {},
    resolveProvider: emailEntryProvider,
    useOutbox: false,
    ...(typeof process.env.EMAIL_FROM === "string" ? { emailFrom: process.env.EMAIL_FROM } : {}),
  });
  return emailEntryServer.bindings;
}
function inspectorEmailOutbox() {
  if (environment !== "development") return undefined;
  inspectorOutbox ??= createLocalEmailOutbox({ root: process.cwd() + "/.relkit/state/emails" });
  return inspectorOutbox;
}
function inspectorMissingVariables(entry) {
  return missingEntryVariables({ graph, application, values: storeValues, databaseServices: [], development: true }, entry);
}
`;

/** Builds the bindings once, on the first invocation that needs dependency sources. */
export const SERVER_EMAILS_SOURCE = `
// var: provider startup builds dependency sources before this line runs.
var emailServer;
function emailsUseOutbox() {
  return environment === "development" && process.env.${SEND_EMAILS_VARIABLE} !== "1";
}
// In the outbox, no email needs its entry, so the provider registry does not require the entry's
// variables.
function emailRegistryGraph(graph) {
  if (createEmailBindings === undefined || !emailsUseOutbox()) return graph;
  const emails = new Set(graph.nodes.filter((node) => node.kind === "email").map((node) => node.id));
  return { ...graph, edges: graph.edges.filter((edge) => edge.kind !== "uses-provider-profile" || !emails.has(edge.from)) };
}
// Builds each email entry's provider at startup, so a missing variable fails startup rather than
// the first send. The outbox needs no entry's variables.
function resolveEmailEntries(providerRegistry) {
  if (createEmailBindings === undefined || emailsUseOutbox()) return;
  for (const node of graph.nodes)
    if (node.kind === "provider" && node.capability === "email") provider(providerRegistry, "email", node.profile);
}
function emailSources(providerRegistry) {
  if (createEmailBindings === undefined) return {};
  emailServer ??= createEmailBindings({
    graph,
    templates: runtimeManifest.templates?.emails ?? {},
    resolveProvider: (entry) => provider(providerRegistry, "email", entry),
    useOutbox: emailsUseOutbox(),
    ...(typeof process.env.EMAIL_FROM === "string" ? { emailFrom: process.env.EMAIL_FROM } : {}),
    outboxRoot: process.cwd() + "/.relkit/state/emails",
    notice: (message) => writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "warn", component: "runtime.emails", message, fields: {}, generationId, graphHash, source: "system" })),
  });
  return emailServer.bindings;
}
${INSPECTOR_EMAILS_SOURCE}`;
