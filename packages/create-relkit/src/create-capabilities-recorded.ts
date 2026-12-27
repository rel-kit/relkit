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
      release: "1.8.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "830299e03732b1e7a6d2412756b6f340a1719f45fac126c021c064686b5552b9",
    freshEvidence: "create-capabilities/1.8.0/fresh.json",
    restartEvidence: "create-capabilities/1.8.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "a4593fc88ef96523c7fcc914ece97adfff21953409aa0aeb64525e898499a3e1",
    freshEvidence: "create-capabilities/1.8.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.8.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "d2c1ebcfc865540bd2c5c087817bc43a048b5a14d3ae8f261f6cf5cb094a6732",
    freshEvidence: "create-capabilities/1.8.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.8.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "1bd5c1ce64db63e7edf9ff9af8a6ddcf50b1ebe68b12516e8d6c3cdfe420b312",
    freshEvidence: "create-capabilities/1.8.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.8.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "605bd53808f71812c4980219447ba790b46b5dba0cd9cab51fa723051fe7cf03",
    freshEvidence: "create-capabilities/1.8.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.8.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "830299e03732b1e7a6d2412756b6f340a1719f45fac126c021c064686b5552b9",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "830299e03732b1e7a6d2412756b6f340a1719f45fac126c021c064686b5552b9",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "a4593fc88ef96523c7fcc914ece97adfff21953409aa0aeb64525e898499a3e1",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "a4593fc88ef96523c7fcc914ece97adfff21953409aa0aeb64525e898499a3e1",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "d2c1ebcfc865540bd2c5c087817bc43a048b5a14d3ae8f261f6cf5cb094a6732",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "d2c1ebcfc865540bd2c5c087817bc43a048b5a14d3ae8f261f6cf5cb094a6732",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "1bd5c1ce64db63e7edf9ff9af8a6ddcf50b1ebe68b12516e8d6c3cdfe420b312",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "1bd5c1ce64db63e7edf9ff9af8a6ddcf50b1ebe68b12516e8d6c3cdfe420b312",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "605bd53808f71812c4980219447ba790b46b5dba0cd9cab51fa723051fe7cf03",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.8.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "605bd53808f71812c4980219447ba790b46b5dba0cd9cab51fa723051fe7cf03",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.8.0/node-24/tasks.json",
  }),
]);
