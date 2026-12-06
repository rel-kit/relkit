import { Migration } from "relkit/database/migrations";

export class Migration20261206034221_notes extends Migration {

  override name = 'Migration20261206034221_notes';

  override up(): void | Promise<void> {
    this.addSql(`create table \`notes\` (\`id\` integer not null primary key autoincrement, \`text\` text not null);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists \`notes\`;`);
  }

}
