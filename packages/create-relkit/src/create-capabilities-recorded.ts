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
      release: "1.4.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "79a763a84657b1f1c28e00d7fa915c19f80bd10a25c2048869bbb4b29d229e1c",
    freshEvidence: "create-capabilities/1.4.1/fresh.json",
    restartEvidence: "create-capabilities/1.4.1/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "1f8bf997c138794ccb9a1c024957d7b7b2b3e933a7cbf092313a4c69ae11546b",
    freshEvidence: "create-capabilities/1.4.1/api/fresh.json",
    restartEvidence: "create-capabilities/1.4.1/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "345c6c7e2d1521459e9352a44e4b283a2e976ad94566f9a97298c33c55b33b2a",
    freshEvidence: "create-capabilities/1.4.1/agent/fresh.json",
    restartEvidence: "create-capabilities/1.4.1/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "7af22aa569392083a2936d0abea75634e01816a71112ce2edcd09019499dc2ea",
    freshEvidence: "create-capabilities/1.4.1/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.4.1/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "e91e1a44d8b53d73ae411fa6f6312cba6931a95892be122ce52936a46fd80ba2",
    freshEvidence: "create-capabilities/1.4.1/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.4.1/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "79a763a84657b1f1c28e00d7fa915c19f80bd10a25c2048869bbb4b29d229e1c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "79a763a84657b1f1c28e00d7fa915c19f80bd10a25c2048869bbb4b29d229e1c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "1f8bf997c138794ccb9a1c024957d7b7b2b3e933a7cbf092313a4c69ae11546b",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "1f8bf997c138794ccb9a1c024957d7b7b2b3e933a7cbf092313a4c69ae11546b",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "345c6c7e2d1521459e9352a44e4b283a2e976ad94566f9a97298c33c55b33b2a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "345c6c7e2d1521459e9352a44e4b283a2e976ad94566f9a97298c33c55b33b2a",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "7af22aa569392083a2936d0abea75634e01816a71112ce2edcd09019499dc2ea",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "7af22aa569392083a2936d0abea75634e01816a71112ce2edcd09019499dc2ea",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "e91e1a44d8b53d73ae411fa6f6312cba6931a95892be122ce52936a46fd80ba2",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.4.1",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "e91e1a44d8b53d73ae411fa6f6312cba6931a95892be122ce52936a46fd80ba2",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.4.1/node-24/tasks.json",
  }),
]);
