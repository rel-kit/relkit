/** Import rules between `relkit` source areas and the integrations that build on them. */

/** Areas that define the contracts integrations implement or call. */
const protocolAreas: ReadonlySet<string> = new Set([
  "agent-adapters",
  "agents",
  "buckets",
  "cache",
  "config",
  "contracts",
  "jobs",
  "observability",
  "provider",
  "realtime",
  // The runtime adapter contract: integrations pick their per-runtime client.
  "runtime",
]);

/** Further areas a named integration may use because it implements them. */
const integrationAreas: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["@relkit/redis", new Set(["providers-local"])],
  // The Postgres backend implements the event provider, reuses the local retry classification, and
  // its outbox writes through a relkit/database context. A failed run keeps the failure record of a
  // coded error. Its worker loops log through the server's own logger.
  [
    "@relkit/postgres",
    new Set(["database", "diagnostics", "events", "providers-local", "runtime-effect"]),
  ],
  // The Trigger.dev SDK is an optional package, and a coded error says why it did not load.
  // Both job services tell a request that was never sent from one whose outcome is unknown.
  ["@relkit/trigger", new Set(["diagnostics"])],
  ["@relkit/inngest", new Set(["diagnostics"])],
  // The MongoDB driver package carries the migrations relkit/database opens through its driver module.
  ["@relkit/mongodb", new Set(["database"])],
  ["@relkit/langchain", new Set(["functions", "invocation", "schema", "tools"])],
  ["@relkit/ai-sdk", new Set(["schema", "tools"])],
  // The email adapters implement the provider contract of `relkit/emails/provider`.
  ["@relkit/resend", new Set(["emails"])],
  ["@relkit/usesend", new Set(["emails"])],
  ["@relkit/ses", new Set(["emails"])],
  // A push adapter implements the provider contract of `relkit/notifications/provider`.
  ["@relkit/fcm", new Set(["notifications"])],
  ["@relkit/onesignal", new Set(["notifications"])],
]);

/** The email engine's packages, which only `relkit/emails` loads (lazily) and `relkit/pdfs` may
 * share React with. Importing `relkit/functions` or `relkit/config` loads none of them. */
const emailEnginePackages: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["react", new Set(["relkit/emails", "relkit/pdfs"])],
  ["react-dom", new Set(["relkit/emails"])],
  ["react-email", new Set(["relkit/emails"])],
]);

/**
 * Finds the area rule an import breaks, if any.
 * @param owner - Importing package name or `relkit/<area>`.
 * @param ownerPath - Repository-relative path of the importing package.
 * @param file - Repository-relative importing file.
 * @param dependency - Imported package or `relkit/<area>`.
 * @returns The rule name and message, or undefined when the import is allowed.
 */
export function areaViolation(
  owner: string,
  ownerPath: string,
  file: string,
  dependency: string,
): { rule: string; message: string } | undefined {
  if (!file.includes("/src/")) return undefined;
  if (owner.startsWith("relkit") && ownerPath === "packages/relkit") {
    const engine = dependency.startsWith("@react-email/") ? "@react-email" : dependency;
    const allowed = emailEnginePackages.get(engine);
    if (engine === "@react-email" || (allowed !== undefined && !allowed.has(owner)))
      return {
        rule: "email-engine-import",
        message: `${owner} imports the email engine package "${dependency}"; only relkit/emails loads it`,
      };
  }
  if (owner === "relkit/engine" && dependency === "relkit/providers-local")
    return {
      rule: "engine-local-provider-import",
      message: "relkit/engine imports local provider implementations from relkit/providers-local",
    };
  if (!ownerPath.startsWith("integrations/packages/") || !dependency.startsWith("relkit/"))
    return undefined;
  const area = dependency.slice("relkit/".length);
  if (protocolAreas.has(area) || integrationAreas.get(owner)?.has(area)) return undefined;
  return {
    rule: "integration-non-protocol-import",
    message: `${owner} imports non-protocol area "${dependency}"`,
  };
}
