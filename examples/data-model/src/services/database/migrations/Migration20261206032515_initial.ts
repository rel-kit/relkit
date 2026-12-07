import { Migration } from "relkit/database/migrations";

export class Migration20261206032515_initial extends Migration {

  override name = 'Migration20261206032515_initial';

  override up(): void | Promise<void> {
    this.addSql(`create table \`memberships\` (\`id\` integer not null primary key autoincrement, \`organizationId\` text not null, \`userId\` integer not null, \`role\` text not null);`);
    this.addSql(`create unique index \`memberships_organizationId_userId_unique\` on \`memberships\` (\`organizationId\`, \`userId\`);`);

    this.addSql(`create table \`users\` (\`id\` integer not null primary key autoincrement, \`email\` text not null, \`active\` integer not null default true);`);
    this.addSql(`create unique index \`users_email_unique\` on \`users\` (\`email\`);`);
  }

}
