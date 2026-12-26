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
      release: "1.6.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "2e0ebdec8c3effa4b388afe9e619215a42b86fa1f4d03f856941d37af9ef7fc2",
    freshEvidence: "create-capabilities/1.6.1/fresh.json",
    restartEvidence: "create-capabilities/1.6.1/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "266e28f7fd03b159883924c22eb34b2d7758e99b5a414421c568b1b1bef8cea3",
    freshEvidence: "create-capabilities/1.6.1/api/fresh.json",
    restartEvidence: "create-capabilities/1.6.1/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "70843f2e2ca313d1cdd20559693c868599952e3cfc3ba2f91efe931ba198f57e",
    freshEvidence: "create-capabilities/1.6.1/agent/fresh.json",
    restartEvidence: "create-capabilities/1.6.1/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "481d8db27d1006b87f0965e67f9c3831d2bcd32780cd6f37c5c141a0ed16eeae",
    freshEvidence: "create-capabilities/1.6.1/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.6.1/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "ba24b32620325041487e5534dc046d50decca0c5ab5c3d5c4885c29a1a93c188",
    freshEvidence: "create-capabilities/1.6.1/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.6.1/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "2e0ebdec8c3effa4b388afe9e619215a42b86fa1f4d03f856941d37af9ef7fc2",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "2e0ebdec8c3effa4b388afe9e619215a42b86fa1f4d03f856941d37af9ef7fc2",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "266e28f7fd03b159883924c22eb34b2d7758e99b5a414421c568b1b1bef8cea3",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "266e28f7fd03b159883924c22eb34b2d7758e99b5a414421c568b1b1bef8cea3",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "70843f2e2ca313d1cdd20559693c868599952e3cfc3ba2f91efe931ba198f57e",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "70843f2e2ca313d1cdd20559693c868599952e3cfc3ba2f91efe931ba198f57e",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "481d8db27d1006b87f0965e67f9c3831d2bcd32780cd6f37c5c141a0ed16eeae",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "481d8db27d1006b87f0965e67f9c3831d2bcd32780cd6f37c5c141a0ed16eeae",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "ba24b32620325041487e5534dc046d50decca0c5ab5c3d5c4885c29a1a93c188",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.6.1",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "ba24b32620325041487e5534dc046d50decca0c5ab5c3d5c4885c29a1a93c188",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.6.1/node-24/tasks.json",
  }),
]);
