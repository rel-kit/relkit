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
import type { AdoptionPlan } from "./migration-adopt-plan.js";
import { adoptTables, keepTables } from "./migration-adopt-tables.js";

/** Writes a migration class that imports `Migration` from RelKit. */
export class RelkitMigrationGenerator extends TSMigrationGenerator {
  /**
   * The adoption plan of the migration being created; none in this base class (Labs).
   * @returns The plan, or undefined.
   */
  protected adoption(): AdoptionPlan | undefined {
    return undefined;
  }

  /**
   * Receives the `up` statements the file holds, after the adoption rewrote them (Labs).
   * @param _up - The statements.
   */
  protected written(_up: readonly string[]): void {}

  /**
   * Generates the file text of one migration.
   * @param className - The migration's class name.
   * @param created - The `up` and `down` statements.
   * @returns The TypeScript source.
   */
  override generateMigrationFile(
    className: string,
    created: { up: string[]; down: string[] },
  ): string {
    const diff = rewritten(this.adoption(), created);
    const pgvector = diff.up.some((statement) =>
      /\b(?:vector|halfvec)\(\d+\)|using hnsw/u.test(statement),
    );
    const up =
      pgvector && !diff.up.some((statement) => /create extension/iu.test(statement))
        ? ["create extension if not exists vector;", ...diff.up]
        : diff.up;
    this.written(up);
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

/**
 * A diff after its adoption plan: the existing tables renamed, or kept beside the imported ones.
 * @param plan - The plan, if any.
 * @param created - The `up` and `down` statements MikroORM wrote.
 * @returns The statements the file holds.
 */
function rewritten(
  plan: AdoptionPlan | undefined,
  created: { up: string[]; down: string[] },
): { up: string[]; down: string[] } {
  if (plan === undefined) return created;
  if (plan.rename) return adoptTables(plan.dialect, plan.adoptions, created);
  return keepTables(plan.dialect, plan.adoptions, created);
}

/**
 * The generator of one service's migrations, which reads that service's adoption plan.
 * @param hooks - The plan of the `create` in progress, and where the written `up` statements go.
 * @returns A generator class for MikroORM's `migrations.generator`.
 */
export function relkitMigrationGenerator(hooks: {
  readonly adoption: () => AdoptionPlan | undefined;
  readonly written: (up: readonly string[]) => void;
}): typeof RelkitMigrationGenerator {
  return class extends RelkitMigrationGenerator {
    protected override adoption(): AdoptionPlan | undefined {
      return hooks.adoption();
    }

    protected override written(up: readonly string[]): void {
      hooks.written(up);
    }
  };
}
