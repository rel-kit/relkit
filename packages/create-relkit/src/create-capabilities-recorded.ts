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
      release: "1.7.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "8a142bbc56530ab0947ddde5b671f290cc11345ffbf91e0a0407122a422e753b",
    freshEvidence: "create-capabilities/1.7.0/fresh.json",
    restartEvidence: "create-capabilities/1.7.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "7753c070b5dd5ae51dea9692f67b7a553e397f36fc652a8aae57dd49a5f61df6",
    freshEvidence: "create-capabilities/1.7.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.7.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "bd7b6548e7878573ec263b1863a3f7f09a773a8b12e7348565939bb8d5cdd982",
    freshEvidence: "create-capabilities/1.7.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.7.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "b28511330b53d49a67f70daec44bf12f7704e659a637048628ebfa5bf8d283fa",
    freshEvidence: "create-capabilities/1.7.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.7.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      bun: "1.4.5",
      typescript: "5.9.3",
      packageCatalogDigest: "d81279c523a7fc6b4ecab6b9834379011cbd672ccee0732e0169d46d13d46f33",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "c418bd32aa9a63ae885c8eca87f700982ba85b0d6ae9604fdad5309d3a71fe47",
    freshEvidence: "create-capabilities/1.7.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.7.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "8a142bbc56530ab0947ddde5b671f290cc11345ffbf91e0a0407122a422e753b",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "8a142bbc56530ab0947ddde5b671f290cc11345ffbf91e0a0407122a422e753b",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "7753c070b5dd5ae51dea9692f67b7a553e397f36fc652a8aae57dd49a5f61df6",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "7753c070b5dd5ae51dea9692f67b7a553e397f36fc652a8aae57dd49a5f61df6",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "bd7b6548e7878573ec263b1863a3f7f09a773a8b12e7348565939bb8d5cdd982",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "bd7b6548e7878573ec263b1863a3f7f09a773a8b12e7348565939bb8d5cdd982",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "b28511330b53d49a67f70daec44bf12f7704e659a637048628ebfa5bf8d283fa",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "b28511330b53d49a67f70daec44bf12f7704e659a637048628ebfa5bf8d283fa",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "c418bd32aa9a63ae885c8eca87f700982ba85b0d6ae9604fdad5309d3a71fe47",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.7.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "c418bd32aa9a63ae885c8eca87f700982ba85b0d6ae9604fdad5309d3a71fe47",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.7.0/node-24/tasks.json",
  }),
]);
