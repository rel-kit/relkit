/**
 * The ordered list of `relkit migrate` codemod rules. In a file each rule sees what the rules
 * before it wrote, and passes repeat until nothing changes. The package rule runs first so later
 * rules only see `relkit` specifiers; the rules that move an application to names start with
 * `service-name-lists`, whose lists the rules after it read. The release check reads rule IDs from
 * this list to require a rule for every breaking changeset.
 */
import type { CodeRule } from "../code-migration.types.js";
import { packageImportsRule } from "./package-imports.js";
import { legacyJobsRule } from "./legacy-jobs.js";
import { removedAliasesRule } from "./removed-aliases.js";
import { errorIdsRule } from "./error-ids.js";
import { dependencyDeclarationsRule } from "./dependency-declarations.js";
import { contextCallsRule } from "./context-calls.js";
import { serviceRoutesRule } from "./service-routes.js";
import { betterAuthFileRule } from "./better-auth-file.js";
import { clientHooksRule } from "./client-hooks.js";
import { agentRuntimeRule } from "./agent-runtime.js";
import { schemaBuilderRule } from "./schema-builder.js";
import { routeAuthRule } from "./route-auth.js";
import { problemDetailsRule } from "./problem-details.js";
import { checkLevelsRule } from "./check-levels.js";
import { idWordRule } from "./id-word.js";
import { serviceNameListsRule } from "./service-name-lists.js";
import { namedExportsRule } from "./named-exports.js";
import { dependenciesByNameRule } from "./dependencies-by-name.js";
import { contextFailRule } from "./context-fail.js";
import { routeMapRule } from "./route-map.js";
import { referencesByNameRule } from "./references-by-name.js";
import { taskJobRule } from "./task-job.js";
import { envVarRule } from "./env-var.js";
import { handlePathsRule } from "./handle-paths.js";
import { providerCategoriesRule } from "./provider-categories.js";
import { testFakesRule } from "./test-fakes.js";
import { agentConnectionRule } from "./agent-connection.js";
import { eventKeysRule } from "./event-keys.js";
import { agentsAdapterImportRule } from "./agents-adapter-import.js";

/** Every codemod, in the order they run. */
export const codeRules: readonly CodeRule[] = [
  packageImportsRule,
  legacyJobsRule,
  removedAliasesRule,
  errorIdsRule,
  dependencyDeclarationsRule,
  contextCallsRule,
  serviceRoutesRule,
  routeAuthRule,
  betterAuthFileRule,
  clientHooksRule,
  agentRuntimeRule,
  problemDetailsRule,
  schemaBuilderRule,
  checkLevelsRule,
  serviceNameListsRule,
  idWordRule,
  namedExportsRule,
  dependenciesByNameRule,
  contextFailRule,
  routeMapRule,
  referencesByNameRule,
  taskJobRule,
  envVarRule,
  handlePathsRule,
  providerCategoriesRule,
  testFakesRule,
  agentConnectionRule,
  eventKeysRule,
  agentsAdapterImportRule,
];
