/**
 * The combinations CI recorded for this release, as versioning writes them: complete fresh and
 * restart measurements on Bun, and functional smokes on Node. Versioning rewrites only this file,
 * so the public declarations in `create-capabilities.ts` keep their lines whatever it records.
 */

import type {
  CreateCapabilityEvidence,
  CreateNodeCapabilityEvidence,
} from "./create-capabilities.types.js";

/** Combinations measured on Bun: 20 fresh and 20 restart starts each. */
export const entries: readonly CreateCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "24f6703989ae694a7f4966f4d22040eceeee2ca50cbd417f1101804988e221c0",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "be9b3998048cda48b1dc339973a5a84a842041bbeb14571f14a9469613c04e51",
    freshEvidence: "create-capabilities/1.1.0/fresh.json",
    restartEvidence: "create-capabilities/1.1.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "24f6703989ae694a7f4966f4d22040eceeee2ca50cbd417f1101804988e221c0",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "4c0be5039535a57f13c8bd9fed797e164a77678cc02c5ad2a784a7efd4316e63",
    freshEvidence: "create-capabilities/1.1.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.1.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "24f6703989ae694a7f4966f4d22040eceeee2ca50cbd417f1101804988e221c0",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "dc5deaa14ae47b49969937930133648329d4396c76b48dfe5057e53363454887",
    freshEvidence: "create-capabilities/1.1.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.1.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "24f6703989ae694a7f4966f4d22040eceeee2ca50cbd417f1101804988e221c0",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "f58cee41461a063c01c0bb14e8eb6910921bc0098023af2110fdb011da22bab8",
    freshEvidence: "create-capabilities/1.1.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.1.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "24f6703989ae694a7f4966f4d22040eceeee2ca50cbd417f1101804988e221c0",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "7a0dd25bbf9867e3936eaf38395e217b4fe4c7cfdb1624ee6f1d003327f62bc2",
    freshEvidence: "create-capabilities/1.1.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.1.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "be9b3998048cda48b1dc339973a5a84a842041bbeb14571f14a9469613c04e51",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "be9b3998048cda48b1dc339973a5a84a842041bbeb14571f14a9469613c04e51",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "4c0be5039535a57f13c8bd9fed797e164a77678cc02c5ad2a784a7efd4316e63",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "4c0be5039535a57f13c8bd9fed797e164a77678cc02c5ad2a784a7efd4316e63",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "dc5deaa14ae47b49969937930133648329d4396c76b48dfe5057e53363454887",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "dc5deaa14ae47b49969937930133648329d4396c76b48dfe5057e53363454887",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "f58cee41461a063c01c0bb14e8eb6910921bc0098023af2110fdb011da22bab8",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "f58cee41461a063c01c0bb14e8eb6910921bc0098023af2110fdb011da22bab8",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "7a0dd25bbf9867e3936eaf38395e217b4fe4c7cfdb1624ee6f1d003327f62bc2",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.1.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "7a0dd25bbf9867e3936eaf38395e217b4fe4c7cfdb1624ee6f1d003327f62bc2",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.1.0/node-24/tasks.json",
  }),
]);
