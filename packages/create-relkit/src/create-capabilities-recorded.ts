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
      release: "1.11.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "434be896583f843ed260dc866827dd0905fe093be03440877a4f9785641d9f6a",
    freshEvidence: "create-capabilities/1.11.0/fresh.json",
    restartEvidence: "create-capabilities/1.11.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "f6d6333e6d8cfeeba32814a720064562e8839e2b5e13b1b2a64870824609554f",
    freshEvidence: "create-capabilities/1.11.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.11.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "b3aca6e34b121046ae2e8a3398e74a22c627535b2d4737f75215541a69912a73",
    freshEvidence: "create-capabilities/1.11.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.11.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "e52cd3c3b6d4ec4454c95e6f6433e70f54b8ebf5359161ea211143b728468036",
    freshEvidence: "create-capabilities/1.11.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.11.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "926578137648161771107f6553f26979f70c121e6c08d55c2d8fdbc40e7677bf",
    freshEvidence: "create-capabilities/1.11.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.11.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "434be896583f843ed260dc866827dd0905fe093be03440877a4f9785641d9f6a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "434be896583f843ed260dc866827dd0905fe093be03440877a4f9785641d9f6a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "f6d6333e6d8cfeeba32814a720064562e8839e2b5e13b1b2a64870824609554f",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "f6d6333e6d8cfeeba32814a720064562e8839e2b5e13b1b2a64870824609554f",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "b3aca6e34b121046ae2e8a3398e74a22c627535b2d4737f75215541a69912a73",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "b3aca6e34b121046ae2e8a3398e74a22c627535b2d4737f75215541a69912a73",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "e52cd3c3b6d4ec4454c95e6f6433e70f54b8ebf5359161ea211143b728468036",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "e52cd3c3b6d4ec4454c95e6f6433e70f54b8ebf5359161ea211143b728468036",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "926578137648161771107f6553f26979f70c121e6c08d55c2d8fdbc40e7677bf",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.11.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "926578137648161771107f6553f26979f70c121e6c08d55c2d8fdbc40e7677bf",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.11.0/node-24/tasks.json",
  }),
]);
