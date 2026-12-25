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
      release: "1.6.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "ffcefe569f6af84806018ff14c06873f212fccaf6edd94faa7f906fa75bb7c48",
    freshEvidence: "create-capabilities/1.6.0/fresh.json",
    restartEvidence: "create-capabilities/1.6.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "fa98be8ad768ded846d9aa3e37c315c95e89ac5d559cc80eb5fd5c4197ac96f0",
    freshEvidence: "create-capabilities/1.6.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.6.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "a048b3ac4f07dc80901d695c46eabbc37d74641c1f4317dfa09108da95f2f000",
    freshEvidence: "create-capabilities/1.6.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.6.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "bcdd9004db91a1d4ec1a479f5f8fbf4628fe4b0caa4b4f42174370818518c01c",
    freshEvidence: "create-capabilities/1.6.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.6.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "3388d1f2af43f7985ec3a398faaa39834a4378cb870231dd79ca478d88a2e4d8",
    freshEvidence: "create-capabilities/1.6.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.6.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "ffcefe569f6af84806018ff14c06873f212fccaf6edd94faa7f906fa75bb7c48",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "ffcefe569f6af84806018ff14c06873f212fccaf6edd94faa7f906fa75bb7c48",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "fa98be8ad768ded846d9aa3e37c315c95e89ac5d559cc80eb5fd5c4197ac96f0",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "fa98be8ad768ded846d9aa3e37c315c95e89ac5d559cc80eb5fd5c4197ac96f0",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "a048b3ac4f07dc80901d695c46eabbc37d74641c1f4317dfa09108da95f2f000",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "a048b3ac4f07dc80901d695c46eabbc37d74641c1f4317dfa09108da95f2f000",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "bcdd9004db91a1d4ec1a479f5f8fbf4628fe4b0caa4b4f42174370818518c01c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "bcdd9004db91a1d4ec1a479f5f8fbf4628fe4b0caa4b4f42174370818518c01c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "3388d1f2af43f7985ec3a398faaa39834a4378cb870231dd79ca478d88a2e4d8",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.6.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "3388d1f2af43f7985ec3a398faaa39834a4378cb870231dd79ca478d88a2e4d8",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.0/node-24/tasks.json",
  }),
]);
