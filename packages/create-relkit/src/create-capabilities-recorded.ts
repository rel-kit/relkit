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
      release: "1.9.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "495ed8f7342c8fb91b5ff4daceb9aae36664d511c976a4e7c27242d0e92c6aa5",
    freshEvidence: "create-capabilities/1.9.0/fresh.json",
    restartEvidence: "create-capabilities/1.9.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "e6e5358c701c9809bf8fe00d63c6ea02c8c41d641cdbf7f0f0db7ef5c074951d",
    freshEvidence: "create-capabilities/1.9.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.9.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "f7d16dadbdab0f95dc9ed0c2a69e427edd37a20bc270ea769706a66f3dac028c",
    freshEvidence: "create-capabilities/1.9.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.9.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "e88db0de5ca1d594949c0331d6f89b6f2f5f9aa71f66f8f0e3c35e79ff6e3a2a",
    freshEvidence: "create-capabilities/1.9.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.9.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "f26af0bfab5d24bc64a580247479a80ece4307dd293b60825608b1c1227bc998",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "28bc244dfd2024a356d85870aaf7384d3c9e901d7a0dfdf454b8acb22d307839",
    freshEvidence: "create-capabilities/1.9.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.9.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "495ed8f7342c8fb91b5ff4daceb9aae36664d511c976a4e7c27242d0e92c6aa5",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "495ed8f7342c8fb91b5ff4daceb9aae36664d511c976a4e7c27242d0e92c6aa5",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "e6e5358c701c9809bf8fe00d63c6ea02c8c41d641cdbf7f0f0db7ef5c074951d",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "e6e5358c701c9809bf8fe00d63c6ea02c8c41d641cdbf7f0f0db7ef5c074951d",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "f7d16dadbdab0f95dc9ed0c2a69e427edd37a20bc270ea769706a66f3dac028c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "f7d16dadbdab0f95dc9ed0c2a69e427edd37a20bc270ea769706a66f3dac028c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "e88db0de5ca1d594949c0331d6f89b6f2f5f9aa71f66f8f0e3c35e79ff6e3a2a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "e88db0de5ca1d594949c0331d6f89b6f2f5f9aa71f66f8f0e3c35e79ff6e3a2a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "28bc244dfd2024a356d85870aaf7384d3c9e901d7a0dfdf454b8acb22d307839",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.9.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "28bc244dfd2024a356d85870aaf7384d3c9e901d7a0dfdf454b8acb22d307839",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.9.0/node-24/tasks.json",
  }),
]);
