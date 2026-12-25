/**
 * Setup of the notifications service's tests: the compiled fixture application, whose service is in
 * the folder `alerts`, on its SQLite test database, with a session the test chooses and rows written
 * by the service's own repositories, which an application does not get.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { importedRepositoriesOf } from "../../packages/relkit/dist/database/imported-entities.js";
import { defineFunction } from "../../packages/relkit/dist/functions/index.js";
import { s } from "../../packages/relkit/dist/schema/index.js";
import { openRelkitTestDatabases } from "../../packages/testing/src/application-database-services.ts";
import { loadApplicationServices } from "../../packages/testing/src/application-service-discovery.ts";
import {
  createTestApplication,
  type TestApplication,
  type TestApplicationOptions,
} from "../../packages/testing/src/index.ts";
import { copyProject } from "../fixtures/cli/commands-core-fixture.ts";
import { cli, load } from "./imported-service-fixture.ts";

type Target = Parameters<TestApplication["runtime"]["invoke"]>[0];

/** The test clock's start; rows are dated from it. */
export const NOW = Date.parse("2026-12-24T12:00:00.000Z");
export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/** A row of the inbox; every other field has a value of its own. */
export interface SeededItem {
  readonly title: string;
  readonly userId?: string;
  readonly notification?: string;
  readonly inbox?: boolean;
  readonly createdAt?: Date;
  readonly archivedAt?: Date;
}

/** The running application, as the tests drive it. */
export interface NotificationsApp {
  /** Signs a user in, or out with null, for the calls that follow. */
  readonly signIn: (id: string | null) => void;
  /** Calls a function of the service by its word. */
  readonly call: <Output>(word: string, input?: object) => Promise<Output>;
  /** Calls the application's function that sends an order's notification. */
  readonly shipOrder: (input: { orderId: string; userId: string }) => Promise<unknown>;
  /** Writes rows of the inbox and returns their IDs. */
  readonly seed: (items: readonly SeededItem[]) => Promise<readonly string[]>;
  /** The test application itself. */
  readonly app: TestApplication;
  /** Calls a function or a task by its file under `src/services/orders` and its export. */
  readonly run: <Output>(file: string, word: string, input: object) => Promise<Output>;
  readonly close: () => Promise<void>;
}

/** Writes a file with the given text into the application before it is compiled. */
export type ExtraFiles = Readonly<Record<string, string>>;

/** Compiles a copy of the fixture with extra files, and starts it with the options of the test. */
export async function notificationsApp(
  files: ExtraFiles = {},
  options: Pick<TestApplicationOptions, "replace"> = {},
): Promise<NotificationsApp> {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  const prepared = await cli(root, "dev", "--prepare");
  if (prepared.code !== 0) throw new Error(prepared.output);

  let user: string | null = null;
  const config = await load<{ default: Parameters<typeof createTestApplication>[0] }>(
    root,
    "relkit.config.ts",
  );
  const app = await createTestApplication(config.default, {
    ...options,
    projectRoot: root,
    fakes: "all",
    startTimeMs: NOW,
    // The databases alone: the session is the test's, so no Better Auth server or its tables.
    services: async (directory, _env, _routes, entries) => {
      const declarations = await Effect.runPromise(loadApplicationServices(directory));
      return openRelkitTestDatabases(declarations, entries);
    },
    context: {
      auth: { getSession: async () => (user === null ? null : { user: { id: user } }) },
    },
  });
  const { alerts } = await load<Record<string, Record<string, Target>>>(
    root,
    "src/services/alerts/service.ts",
  );
  const { shipOrder } = await load<Record<string, Target>>(
    root,
    "src/services/orders/functions/ship-order.function.ts",
  );
  return {
    app,
    run: async <Output>(file: string, word: string, input: object) => {
      const members = await load<Record<string, Target>>(root, `src/services/orders/${file}`);
      return app.runtime.invoke(members[word]!, input as never) as Promise<Output>;
    },
    shipOrder: (input) => app.runtime.invoke(shipOrder!, input as never),
    signIn: (id) => {
      user = id;
    },
    call: <Output>(word: string, input: object = {}) =>
      app.runtime.invoke(alerts![`function:${word}`]!, input as never) as Promise<Output>,
    seed: (items) =>
      app.runtime.invoke(seedItems as unknown as Target, { items } as never) as Promise<
        readonly string[]
      >,
    close: () => app.close(),
  };
}

const seedItems = defineFunction({
  id: "test.seedItems",
  input: s.object({ items: s.array(s.unknown()) }),
  output: s.array(s.string()),
  dependencies: { databases: ["database"] } as {},
  handler: async ({ items }, context) => {
    const { alertsItems } = importedRepositoriesOf(Reflect.get(context, "database")) as {
      readonly alertsItems: { insert(args: object): Promise<{ readonly id: string }> };
    };
    const ids: string[] = [];
    for (const item of items as readonly SeededItem[]) {
      const row = await alertsItems.insert({
        data: {
          userId: "ada",
          notification: "orders.orderShipped",
          inbox: true,
          createdAt: new Date(NOW),
          ...item,
        },
      });
      ids.push(row.id);
    }
    return ids;
  },
});
