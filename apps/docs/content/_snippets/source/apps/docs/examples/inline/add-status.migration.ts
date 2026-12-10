/** A MongoDB migration that writes a default status to every product. */
import { Migration } from "@relkit/mongodb/migrations";

export class Migration20261207000000 extends Migration {
  override async up(): Promise<void> {
    await this.getCollection("products").updateMany({}, { $set: { status: "draft" } });
  }
}
