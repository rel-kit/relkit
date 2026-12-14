import runtimeActivationFingerprint from "./runtime-activation.json" with { type: "json" };
import { bindDescriptorIdentity as __relkit_bindDescriptorIdentity } from "relkit/host";
import * as __relkit_module_0 from "../../relkit.config.ts";
import * as __relkit_module_1 from "../../src/routes/users/route.ts";
import * as __relkit_module_2 from "../../src/services/database/migrations/Migration20261206032515_initial.ts";
import * as __relkit_module_3 from "../../src/services/database/service.ts";
import * as __relkit_module_4 from "../../src/services/users/functions/list-users.function.ts";
import * as __relkit_module_5 from "../../src/services/users/functions/register-member.function.ts";
import * as __relkit_module_6 from "../../src/services/users/functions/update-user-email.function.ts";
import * as __relkit_module_7 from "../../src/services/users/service.ts";

__relkit_bindDescriptorIdentity(__relkit_module_0["default"], "relkit.example-data-model");
__relkit_bindDescriptorIdentity(__relkit_module_1["routes"]["GET"], "route.get.users");
__relkit_bindDescriptorIdentity(__relkit_module_3["database"], "database");
__relkit_bindDescriptorIdentity(__relkit_module_4["listUsers"], "users.listUsers");
__relkit_bindDescriptorIdentity(__relkit_module_5["registerMember"], "users.registerMember");
__relkit_bindDescriptorIdentity(__relkit_module_6["updateUserEmail"], "users.updateUserEmail");
__relkit_bindDescriptorIdentity(__relkit_module_7["users"], "users");

export const manifestContractVersion = 11 as const;
export const manifestGeneratorVersion = 7 as const;
export const manifestGraphHash = "sha256:d1b025f84e5b932dd9f98fe04d50fe14ca4d0588485c023c59f724312544d5a8" as const;
export const runtimeIntegrationsPlanReference = { version: 1, fileName: "runtime-integrations.plan.json", graphHash: manifestGraphHash } as const;
export const runtimeManifest = {
  contractVersion: manifestContractVersion,
  generatorVersion: manifestGeneratorVersion,
  graphHash: manifestGraphHash,
  activationFingerprint: runtimeActivationFingerprint,
  functions: { "users.listUsers": __relkit_module_4["listUsers"].handler, "users.registerMember": __relkit_module_5["registerMember"].handler, "users.updateUserEmail": __relkit_module_6["updateUserEmail"].handler },
  targets: { "users.listUsers": __relkit_module_4["listUsers"], "users.registerMember": __relkit_module_5["registerMember"], "users.updateUserEmail": __relkit_module_6["updateUserEmail"] },
  agents: {  },
  channels: {  },
  tools: {  },
  routes: { "route.get.users": __relkit_module_1["routes"]["GET"] },
  constants: {  },
  prompts: {  },
  services: { "database": __relkit_module_3["database"], "users": __relkit_module_7["users"] },
  tasks: {  },
  jobs: {  },
  runtimeIntegrationsPlan: runtimeIntegrationsPlanReference,
  middleware: {  },
  hooks: {  },
  requestTransforms: {  },
  application: __relkit_module_0["default"],
  databaseMigrations: { "database": [{ name: "Migration20261206032515_initial", module: __relkit_module_2 }] },
} as const;
