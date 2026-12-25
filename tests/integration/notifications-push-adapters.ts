/**
 * An integration package with push adapters, installed in the application under test: `beacon` sends
 * to devices and keeps groups, `herald` sends to users, whose devices it holds, and can do all an
 * adapter can, and `flare` only sends. Each asks the stub that `PUSH_STUB_URL` names what to answer. Without one they print a line and answer with an error, so
 * that a test in which no provider may be called fails.
 */
const ID = "push-fixture";
/** `relkit check` reads the metadata of a community package by this form of its name. */
const PACKAGE = `relkit-${ID}`;

const MANIFEST = {
  name: PACKAGE,
  version: "1.0.0",
  type: "module",
  exports: { ".": "./index.js", "./runtime": "./runtime.js" },
  relkit: {
    integration: {
      id: ID,
      exports: {
        authoring: ".",
        runtime: {
          export: "./runtime",
          registrations: ["beacon", "herald", "flare"].map((adapterId) => ({
            capability: "push",
            adapterId,
            protocolVersion: 1,
          })),
        },
      },
    },
  },
};

/** The files of the package, and the application's manifest, which declares it. */
export const PUSH_PACKAGE: Readonly<Record<string, string>> = {
  "package.json": JSON.stringify({
    name: "notifications-app",
    type: "module",
    dependencies: { relkit: "workspace:*", [PACKAGE]: MANIFEST.version },
  }),
  [`node_modules/${PACKAGE}/package.json`]: JSON.stringify(MANIFEST),
  [`node_modules/${PACKAGE}/index.js`]: `import { definePushBehavior } from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";

// The graph holds no value of a sensitive field, and \`false\` has to reach the server.
const identityField = (value) => (value === false ? { required: false } : { sensitive: true });
const adapter = (adapterId, behavior) => (connection = {}) =>
  defineProviderAdapter({
    integration: defineIntegrationReference("${ID}"),
    capability: defineProviderCapability("push"),
    adapterId,
    connectionContract: defineConnectionContract({
      key: { sensitive: true },
      appUrl: { required: false },
      ...(behavior.identity ? { identityKey: identityField(connection.identityKey) } : {}),
    }),
    connection,
    behavior: definePushBehavior(behavior),
    variables: {
      key: { name: adapterId.toUpperCase() + "_KEY", type: "secret-string" },
      ...(behavior.identity
        ? { identityKey: { name: adapterId.toUpperCase() + "_IDENTITY_KEY", type: "secret-string" } }
        : {}),
    },
  });

export const beacon = adapter("beacon", {
  targets: "device",
  addresses: ["token"],
  ownedFields: ["token"],
  audiences: { maxBytes: 1_500 },
  groups: true,
});
export const herald = adapter("herald", {
  targets: "user",
  audiences: { maxBytes: 3_000 },
  groups: true,
  languages: true,
  cancel: true,
  forget: true,
  identity: true,
});
export const flare = adapter("flare", { targets: "device", addresses: ["token"] });
`,
  [`node_modules/${PACKAGE}/runtime.js`]: `const ask = async (asked, { signal, entry, idempotencyKey }) => {
  const stub = process.env.PUSH_STUB_URL;
  if (stub === undefined) {
    console.error("PUSH_PROVIDER_CALLED");
    return { status: "retry", reason: "The fixture sends nothing." };
  }
  const call = { ...asked, entry, idempotencyKey, process: process.pid };
  const response = await fetch(stub, { method: "POST", body: JSON.stringify(call), signal });
  const answer = await response.json();
  // As a client library does that prints the request it could not send.
  if (answer.throws) throw new Error("Request failed: " + JSON.stringify(call));
  return answer;
};
const create = () => ({
  value: {
    send: (message, target, context) => ask({ message, target }, context),
    sync: (change, context) => ask({ change }, context),
    cancel: (id, context) => ask({ cancelled: id }, context),
    identify: async (userId) => {
      const key = process.env.HERALD_IDENTITY_KEY;
      // As a crypto library does that quotes the key it could not read.
      if (key.startsWith("broken")) throw new TypeError("Not a key: " + key);
      return { token: "proof-of-" + userId, expiresAt: new Date(Date.now() + 600_000) };
    },
  },
});

export const runtimeIntegration = {
  kind: "runtime-integration",
  integrationId: "${ID}",
  registrations: ["beacon", "herald", "flare"].map((adapterId) => ({
    capability: "push",
    adapterId,
    protocolVersion: 1,
    create,
  })),
};
`,
};

/** The application's configuration with every adapter; a push without a choice uses `beacon`. */
export const PUSH_CONFIG = `import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";
import { beacon, flare, herald } from "${PACKAGE}";

export default defineApp({
  id: "notifications-app",
  env: defineEnv({}),
  database: { default: sqlite() },
  providers: { push: { default: beacon(), users: herald(), plain: flare() } },
});
`;
