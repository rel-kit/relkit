/**
 * The generator of MongoDB migration files: a blank class that imports `Migration` from
 * `@relkit/mongodb/migrations`, so an application needs no MikroORM package of its own, with a
 * `createSearchIndex` call in `up` and a `dropSearchIndex` call in `down` for each new vector index.
 */
import { TSMigrationGenerator } from "@mikro-orm/migrations-mongodb";
import type { MongoSearchIndex } from "relkit/database/server";

/** Writes RelKit's MongoDB migration class. */
export class RelkitMongoGenerator extends TSMigrationGenerator {
  /** The search indexes the next generated file creates; set by `create` before it runs. */
  static pending: readonly MongoSearchIndex[] = [];

  /**
   * Generates the file text of one migration.
   * @param className - The migration's class name.
   * @returns The TypeScript source.
   */
  override generateMigrationFile(className: string): string {
    const indexes = RelkitMongoGenerator.pending;
    const up = indexes.map(
      (index) =>
        `    await this.createSearchIndex(${JSON.stringify(index, null, 2).replaceAll("\n", "\n    ")});\n`,
    );
    const down = indexes.map(
      (index) =>
        `    await this.dropSearchIndex(${JSON.stringify(index.collection)}, ${JSON.stringify(index.name)});\n`,
    );
    return [
      'import { Migration } from "@relkit/mongodb/migrations";\n\n',
      `export class ${className} extends Migration {\n`,
      `  override name = "${className}";\n\n`,
      "  override async up(): Promise<void> {\n",
      "    // MongoDB has no schema diff: write this migration's changes by hand.\n",
      ...up,
      "  }\n\n",
      "  override async down(): Promise<void> {\n",
      ...down,
      "  }\n",
      "}\n",
    ].join("");
  }
}
