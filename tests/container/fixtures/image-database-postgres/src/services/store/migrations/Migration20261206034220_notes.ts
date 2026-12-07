import { Migration } from "relkit/database/migrations";

export class Migration20261206034220_notes extends Migration {

  override name = 'Migration20261206034220_notes';

  override up(): void | Promise<void> {
    this.addSql(`create table "notes" ("id" serial primary key, "text" varchar(255) not null);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "notes" cascade;`);
  }

}
