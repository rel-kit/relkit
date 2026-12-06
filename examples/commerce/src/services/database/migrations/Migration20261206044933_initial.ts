import { Migration } from "relkit/database/migrations";

export class Migration20261206044933_initial extends Migration {

  override name = 'Migration20261206044933_initial';

  override up(): void | Promise<void> {
    this.addSql(`create table \`announcements\` (\`id\` integer not null primary key autoincrement, \`message\` text not null, \`created_at\` text not null);`);

    this.addSql(`create table \`user\` (\`id\` text not null primary key, \`name\` text not null, \`email\` text not null, \`emailVerified\` integer not null, \`image\` text null, \`createdAt\` datetime not null, \`updatedAt\` datetime not null);`);
    this.addSql(`create unique index \`user_email_unique\` on \`user\` (\`email\`);`);

    this.addSql(`create table \`session\` (\`id\` text not null primary key, \`expiresAt\` datetime not null, \`token\` text not null, \`createdAt\` datetime not null, \`updatedAt\` datetime not null, \`ipAddress\` text null, \`userAgent\` text null, \`userId\` text not null, constraint \`session_userId_foreign\` foreign key (\`userId\`) references \`user\` (\`id\`) on delete cascade);`);
    this.addSql(`create unique index \`session_token_unique\` on \`session\` (\`token\`);`);
    this.addSql(`create index \`session_userId_index\` on \`session\` (\`userId\`);`);

    this.addSql(`create table \`account\` (\`id\` text not null primary key, \`accountId\` text not null, \`providerId\` text not null, \`userId\` text not null, \`accessToken\` text null, \`refreshToken\` text null, \`idToken\` text null, \`accessTokenExpiresAt\` datetime null, \`refreshTokenExpiresAt\` datetime null, \`scope\` text null, \`password\` text null, \`createdAt\` datetime not null, \`updatedAt\` datetime not null, constraint \`account_userId_foreign\` foreign key (\`userId\`) references \`user\` (\`id\`) on delete cascade);`);
    this.addSql(`create index \`account_userId_index\` on \`account\` (\`userId\`);`);

    this.addSql(`create table \`verification\` (\`id\` text not null primary key, \`identifier\` text not null, \`value\` text not null, \`expiresAt\` datetime not null, \`createdAt\` datetime not null, \`updatedAt\` datetime not null);`);
    this.addSql(`create index \`verification_identifier_index\` on \`verification\` (\`identifier\`);`);

    this.addSql(`create table \`users\` (\`id\` integer not null primary key autoincrement, \`email\` text not null);`);
    this.addSql(`create unique index \`users_email_unique\` on \`users\` (\`email\`);`);
  }

  override down(): void | Promise<void> {

    this.addSql(`drop table if exists \`announcements\`;`);
    this.addSql(`drop table if exists \`user\`;`);
    this.addSql(`drop table if exists \`session\`;`);
    this.addSql(`drop table if exists \`account\`;`);
    this.addSql(`drop table if exists \`verification\`;`);
    this.addSql(`drop table if exists \`users\`;`);
  }

}
