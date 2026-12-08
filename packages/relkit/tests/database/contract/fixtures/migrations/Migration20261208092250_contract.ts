import { Migration } from "relkit/database/migrations";

export class Migration20261208092250_contract extends Migration {

  override name = 'Migration20261208092250_contract';

  override up(): void | Promise<void> {
    this.addSql(`create table \`contract_customers\` (\`id\` integer not null primary key autoincrement, \`email\` text not null, \`name\` text null, \`active\` integer not null default true, \`tier\` text check (\`tier\` in ('free', 'paid')) not null default 'free', \`created_at\` datetime not null, \`updated_at\` datetime not null);`);
    this.addSql(`create unique index \`contract_customers_email_unique\` on \`contract_customers\` (\`email\`);`);

    this.addSql(`create table \`contract_orders\` (\`id\` integer not null primary key autoincrement, \`organization_id\` text not null, \`status\` text check (\`status\` in ('open', 'paid', 'cancelled')) not null, \`total\` integer not null, \`quantity\` integer not null default 1, \`rate\` double null, \`amount\` numeric(10,0) null, \`serial\` bigint null, \`note\` text null, \`reference\` text null, \`details\` json null, \`placed_on\` date null, \`placed_at\` datetime null, \`customer_id\` integer not null, constraint \`contract_orders_customer_id_foreign\` foreign key (\`customer_id\`) references \`contract_customers\` (\`id\`));`);
    this.addSql(`create index \`contract_orders_customer_id_index\` on \`contract_orders\` (\`customer_id\`);`);
  }

  override down(): void | Promise<void> {

    this.addSql(`drop table if exists \`contract_customers\`;`);
    this.addSql(`drop table if exists \`contract_orders\`;`);
  }

}
