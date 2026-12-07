/**
 * The generator of RelKit's migration files: MikroORM's TypeScript migration class, importing
 * `Migration` from `relkit/database/migrations`. An application lists `relkit`, not
 * `@mikro-orm/migrations`, so a file that imported MikroORM's package directly would not resolve
 * under a strict install (pnpm) and could pick another copy of the core. A migration that creates a
 * pgvector column or index starts with `create extension if not exists vector`, which MikroORM's
 * schema diff never writes. Its HNSW index is built with `create index concurrently`, so the build
 * does not block writes, and the migration is non-transactional, since Postgres refuses a
 * concurrent build inside a transaction.
 */
import { TSMigrationGenerator } from "@mikro-orm/migrations";

/** Writes a migration class that imports `Migration` from RelKit. */
export class RelkitMigrationGenerator extends TSMigrationGenerator {
  /**
   * Generates the file text of one migration.
   * @param className - The migration's class name.
   * @param diff - The `up` and `down` statements.
   * @returns The TypeScript source.
   */
  override generateMigrationFile(
    className: string,
    diff: { up: string[]; down: string[] },
  ): string {
    const pgvector = diff.up.some((statement) =>
      /\b(?:vector|halfvec)\(\d+\)|using hnsw/u.test(statement),
    );
    const up =
      pgvector && !diff.up.some((statement) => /create extension/iu.test(statement))
        ? ["create extension if not exists vector;", ...diff.up]
        : diff.up;
    const concurrent = up.map((statement) =>
      statement.replace(
        /^create index (?="[^"]+" on "[^"]+" using hnsw)/iu,
        "create index concurrently ",
      ),
    );
    const source = super
      .generateMigrationFile(className, { up: concurrent, down: diff.down })
      .replace(
        "import { Migration } from '@mikro-orm/migrations';",
        'import { Migration } from "relkit/database/migrations";',
      );
    if (concurrent.every((statement, index) => statement === up[index])) return source;
    return source.replace(
      /\}\n$/u,
      "  override isTransactional(): boolean {\n    return false;\n  }\n\n}\n",
    );
  }
}
