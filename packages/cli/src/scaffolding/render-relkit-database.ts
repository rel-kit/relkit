/**
 * Plans `relkit add database --driver <sqlite | postgres | mysql | mongo>`: the `database` entry in
 * relkit.config.ts unless one exists, an example entity, the `relkit/database` service and the
 * migration scripts. Only the driver's RelKit package is installed: nothing for `sqlite()`, which
 * `relkit` carries, `@relkit/postgres` for `postgres()` and
 * `@relkit/mysql` for `mysql()` and `@relkit/mongodb` for `mongo()`. Planning records edits; the add
 * transaction writes, installs and verifies them, and no database is opened.
 */
import { Effect } from "effect";
import { dirname } from "node:path";
import { observeExecution } from "relkit/contracts/operation";
import { domainError, domainTry, scaffoldErrors } from "create-relkit/generator-errors";
import { ADD_FAILURE_CODES, AddScaffoldError, type AddRequest } from "create-relkit/add-types";
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";
import { scaffoldServiceBoundary } from "./scaffold-layout.js";
import { PlanBuilder } from "./plan-builder.js";
import { configureProviderProfile } from "./provider-profile-publication.js";
import { providerDefinitions, type ProviderDefinition } from "./provider-planning-definitions.js";

/** The `database` entry of each driver. */
const ENTRIES: Record<"sqlite" | "postgres" | "mysql" | "mongo", ProviderDefinition> = {
  sqlite: {
    adapter: "sqlite",
    // The path is pinned, so the app runs with no variable set; edit it to move the file.
    expression: 'sqlite({ path: "./.relkit/state/app.sqlite" })',
    imports: ['import { sqlite } from "relkit/database";'],
    dependencies: [],
    environment: [],
    variables: [],
  },
  postgres: providerDefinitions.entryDefinition("postgres"),
  mysql: providerDefinitions.entryDefinition("mysql"),
  mongo: providerDefinitions.entryDefinition("mongo"),
};

/**
 * The example entity: a MongoDB entity takes the key `t.id("objectId")`.
 * @param driver - The entry's driver.
 * @returns The file text.
 */
const itemEntity = (driver: string) => `import { defineEntity } from "relkit/database";

export const Item = defineEntity("Item", (t) => ({
  id: t.id(${driver === "mongo" ? '"objectId"' : ""}),
  name: t.string(),
  ...t.timestamps(),
}));
`;

/** The service registering it. */
const SERVICE = `import { defineDatabase } from "relkit/database";
import { Item } from "./entities/item.entity.js";

export const database = defineDatabase({ entities: { items: Item } });
`;

/**
 * Plans the database service.
 * @param builder - Per-request planning owner.
 * @param request - The normalized request.
 * @returns Completion after the edits, dependency, scripts and next steps are recorded.
 */
export const renderDatabaseEffect = Effect.fn("Scaffold.renderDatabase")(
  function* (builder: PlanBuilder, request: Extract<AddRequest, { kind: "database" }>) {
    if (builder.discovery.services.some((service) => service.capability === "database"))
      return yield* domainError(
        new AddScaffoldError(ADD_FAILURE_CODES.collision, "A database service already exists."),
      );
    const entries = builder.profiles.filter((item) => item.capability === "database");
    const existing = entries.find((item) => item.isDefault) ?? entries[0];
    const definition = ENTRIES[request.driver];
    if (existing === undefined)
      yield* configureProviderProfile(
        builder,
        "database" as never,
        {},
        "database",
        [],
        "default",
        definition,
      );
    else if (existing.adapter !== undefined && existing.adapter !== request.driver)
      return yield* domainError(
        new AddScaffoldError(
          ADD_FAILURE_CODES.usage,
          `database.${existing.name} is ${existing.adapter}(), not ${request.driver}(): pass --driver ${existing.adapter}, or change the entry.`,
        ),
      );
    else
      for (const dependency of definition.dependencies) yield* builder.dependencyEffect(dependency);
    const servicePath = yield* domainTry(() =>
      scaffoldServiceBoundary(builder.discovery, "database"),
    );
    yield* builder.createEffect(
      `${dirname(servicePath)}/entities/item.entity.ts`,
      itemEntity(request.driver),
    );
    yield* builder.createEffect(servicePath, SERVICE);
    yield* builder.scriptEffect("db:generate", "relkit db migrate create");
    yield* builder.scriptEffect("db:migrate", "relkit db migrate up");
    if (request.driver === "sqlite") {
      yield* builder.gitignoreEffect("*.sqlite");
      yield* builder.gitignoreEffect("*.sqlite-*");
    } else
      yield* builder.warningEffect(
        "database-url-required",
        `Set ${definition.variables?.[0] ?? "DATABASE_URL"} to the database's connection string before migrating or starting the app.`,
      );
    const commands = packageManagerCommands(projectPackageManager(builder.discovery.projectRoot));
    yield* builder.nextStepEffect(commands.run("db:generate"));
    yield* builder.nextStepEffect(commands.run("db:migrate"));
    yield* builder.registerArtifactEffect("service", {
      domain: "database",
      path: servicePath,
      binding: "database",
      id: "database",
    });
  },
  (effect) => observeExecution("generator", "planning.renderDatabase", scaffoldErrors(effect)),
);
