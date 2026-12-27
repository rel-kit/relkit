/**
 * The databases the imported-service database tests run on: SQLite always, and Postgres when
 * `RELKIT_TEST_POSTGRES_URL` names a server, where each application gets a fresh database. A test
 * that also covers MySQL adds `MYSQL`, which `RELKIT_TEST_MYSQL_URL` turns on the same way. A
 * dialect switches the fixture application to its entry, gives the variables of `relkit db migrate`
 * and the server, and queries the application's database.
 */
import { Database } from "bun:sqlite";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const BIN = join(import.meta.dir, "../../packages/cli/src/bin.ts");

/** One database the tests run on. */
export interface Dialect {
  readonly name: "sqlite" | "postgres" | "mysql";
  /** Switches the application to this database and returns its variables. */
  readonly prepare: (root: string) => Promise<Readonly<Record<string, string>>>;
  /** Runs a statement on the application's database and returns its rows. */
  readonly query: (root: string, sql: string) => Promise<readonly Record<string, unknown>[]>;
}

const SQLITE: Dialect = {
  name: "sqlite",
  prepare: async (root) => ({ DATABASE_PATH: join(root, ".relkit/state/app.db") }),
  query: async (root, sql) => {
    const database = new Database(join(root, ".relkit/state/app.db"));
    try {
      // The server under test writes from its workers too, so a statement waits for its turn.
      database.exec("pragma busy_timeout = 5000");
      return database.query(sql).all() as Record<string, unknown>[];
    } finally {
      database.close();
    }
  },
};

/** Runs statements on a server's database. */
async function onServer<T>(url: string, run: (client: import("bun").SQL) => Promise<T>) {
  // Bun's MySQL client may refuse a first login without TLS unless it may ask for the server's key.
  const client = new (await import("bun")).SQL({
    url,
    ...(url.startsWith("mysql:") ? { allowPublicKeyRetrieval: true } : {}),
  });
  try {
    return await run(client);
  } finally {
    await client.close();
  }
}

/** A server, with one database per application named after its folder. */
function serverDialect(name: "postgres" | "mysql", server: string): Dialect {
  const urlOf = (root: string) => {
    const url = new URL(server);
    url.pathname = `/relkit_import_${root.split("-").at(-1)!.toLowerCase()}`;
    return url.toString();
  };
  return {
    name,
    prepare: async (root) => {
      const config = join(root, "relkit.config.ts");
      await writeFile(
        config,
        (await readFile(config, "utf8"))
          .replace(
            'import { sqlite } from "relkit/database";',
            `import { ${name} } from "@relkit/${name}";`,
          )
          .replace("sqlite()", `${name}()`),
      );
      // The copy links the workspace's packages; `relkit db migrate` also needs it declared.
      const manifest = join(root, "package.json");
      const declared = JSON.parse(await readFile(manifest, "utf8")) as {
        dependencies?: Record<string, string>;
      };
      declared.dependencies = { ...declared.dependencies, [`@relkit/${name}`]: "workspace:*" };
      await writeFile(manifest, JSON.stringify(declared, null, 2));
      const url = urlOf(root);
      await onServer(server, (client) =>
        client.unsafe(`create database ${new URL(url).pathname.slice(1)}`),
      );
      return { [name === "mysql" ? "MYSQL_URL" : "DATABASE_URL"]: url };
    },
    query: (root, sql) =>
      onServer(
        urlOf(root),
        async (client) => (await client.unsafe(sql)) as Record<string, unknown>[],
      ),
  };
}

/** SQLite, and Postgres when `RELKIT_TEST_POSTGRES_URL` is set. */
export const DIALECTS: readonly Dialect[] = [
  SQLITE,
  ...(process.env.RELKIT_TEST_POSTGRES_URL === undefined
    ? []
    : [serverDialect("postgres", process.env.RELKIT_TEST_POSTGRES_URL)]),
];

/** MySQL when `RELKIT_TEST_MYSQL_URL` is set. */
export const MYSQL: readonly Dialect[] =
  process.env.RELKIT_TEST_MYSQL_URL === undefined
    ? []
    : [serverDialect("mysql", process.env.RELKIT_TEST_MYSQL_URL)];

/**
 * Runs `relkit db migrate` in the application, as a user would.
 * @param root - The application.
 * @param env - The dialect's variables.
 * @param args - The subcommand and its flags.
 * @returns The exit code and the output.
 */
export async function migrate(
  root: string,
  env: Readonly<Record<string, string>>,
  ...args: string[]
) {
  const child = Bun.spawn([process.execPath, BIN, "db", "migrate", ...args], {
    cwd: root,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code: await child.exited, output: `${out}${err}` };
}

/**
 * The number of rows of a table, as a number on both dialects.
 * @param dialect - The dialect.
 * @param root - The application.
 * @param table - The table.
 * @returns Its row count.
 */
export async function count(dialect: Dialect, root: string, table: string): Promise<number> {
  const rows = await dialect.query(root, `select count(*) as n from ${table}`);
  return Number(rows[0]?.["n"]);
}
