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
      release: "1.5.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/minimal",
      snapshotProtocol: 1,
    }),
    templateDigest: "7aeac476dc8d9e04b4168f8bca1e508062ae2ee282caa6680cf501ee611d9c6b",
    freshEvidence: "create-capabilities/1.5.0/fresh.json",
    restartEvidence: "create-capabilities/1.5.0/restart.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/api",
      snapshotProtocol: 1,
    }),
    templateDigest: "a9d6336105c6616985397cb1e0bd1b9b62425b8607d40d62cbc2c1a13440ba36",
    freshEvidence: "create-capabilities/1.5.0/api/fresh.json",
    restartEvidence: "create-capabilities/1.5.0/api/restart.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/agent",
      snapshotProtocol: 1,
    }),
    templateDigest: "c962ca9c9f1ae1e32493bb23e308d5ec1bacbd7368260750e225fcd15c07bd5c",
    freshEvidence: "create-capabilities/1.5.0/agent/fresh.json",
    restartEvidence: "create-capabilities/1.5.0/agent/restart.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/fullstack",
      snapshotProtocol: 1,
    }),
    templateDigest: "42caf493d44ddfdd96131d5006e02c7e93625172ef4b60d872c2445e058d7827",
    freshEvidence: "create-capabilities/1.5.0/fullstack/fresh.json",
    restartEvidence: "create-capabilities/1.5.0/fullstack/restart.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      bun: "1.3.10",
      typescript: "5.9.3",
      packageCatalogDigest: "b5c55ffdc275e83cbfb13b20482e5445d170af8e3466b8c8d1d0a439b95d4547",
      template: "default/v1/tasks",
      snapshotProtocol: 1,
    }),
    templateDigest: "640fc8784dc5e3d8fb6dac4ef6dc52c2435d63ed9687f6e2afee2d99829ffeb0",
    freshEvidence: "create-capabilities/1.5.0/tasks/fresh.json",
    restartEvidence: "create-capabilities/1.5.0/tasks/restart.json",
  }),
]);

/** Combinations a functional smoke created and ran on Node with no Bun. */
export const nodeEntries: readonly CreateNodeCapabilityEvidence[] = Object.freeze([
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "22.23.5",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "7aeac476dc8d9e04b4168f8bca1e508062ae2ee282caa6680cf501ee611d9c6b",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-22/minimal.json",
  }),
  Object.freeze({
    template: "minimal",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "24.22.3",
      template: "default/v1/minimal",
      packageManager: "npm",
    }),
    templateDigest: "7aeac476dc8d9e04b4168f8bca1e508062ae2ee282caa6680cf501ee611d9c6b",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-24/minimal.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "22.23.5",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "a9d6336105c6616985397cb1e0bd1b9b62425b8607d40d62cbc2c1a13440ba36",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-22/api.json",
  }),
  Object.freeze({
    template: "api",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "24.22.3",
      template: "default/v1/api",
      packageManager: "npm",
    }),
    templateDigest: "a9d6336105c6616985397cb1e0bd1b9b62425b8607d40d62cbc2c1a13440ba36",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-24/api.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "22.23.5",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "c962ca9c9f1ae1e32493bb23e308d5ec1bacbd7368260750e225fcd15c07bd5c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-22/agent.json",
  }),
  Object.freeze({
    template: "agent",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "24.22.3",
      template: "default/v1/agent",
      packageManager: "npm",
    }),
    templateDigest: "c962ca9c9f1ae1e32493bb23e308d5ec1bacbd7368260750e225fcd15c07bd5c",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-24/agent.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "22.23.5",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "42caf493d44ddfdd96131d5006e02c7e93625172ef4b60d872c2445e058d7827",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-22/fullstack.json",
  }),
  Object.freeze({
    template: "fullstack",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "24.22.3",
      template: "default/v1/fullstack",
      packageManager: "npm",
    }),
    templateDigest: "42caf493d44ddfdd96131d5006e02c7e93625172ef4b60d872c2445e058d7827",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-24/fullstack.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "22.23.5",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "640fc8784dc5e3d8fb6dac4ef6dc52c2435d63ed9687f6e2afee2d99829ffeb0",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-22/tasks.json",
  }),
  Object.freeze({
    template: "tasks",
    examples: true,
    identity: Object.freeze({
      release: "1.5.0",
      node: "24.22.3",
      template: "default/v1/tasks",
      packageManager: "npm",
    }),
    templateDigest: "640fc8784dc5e3d8fb6dac4ef6dc52c2435d63ed9687f6e2afee2d99829ffeb0",
    steps: ["create", "tests", "check", "typecheck", "build", "start and health"],
    smokeEvidence: "create-capabilities/1.5.0/node-24/tasks.json",
  }),
]);
