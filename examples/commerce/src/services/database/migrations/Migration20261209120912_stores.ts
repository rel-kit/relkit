import { Migration } from "relkit/database/migrations";

export class Migration20261209120912_stores extends Migration {

  override name = 'Migration20261209120912_stores';

  override up(): void | Promise<void> {
    this.addSql(`create table \`relkit_audit_records\` (\`id\` text not null primary key, \`entity\` text not null, \`action\` text not null, \`key\` json null, \`fields\` json not null, \`actor\` text null, \`function_id\` text null, \`invocation_id\` text null, \`at\` datetime not null);`);

    this.addSql(`create table \`customers\` (\`id\` integer not null primary key autoincrement, \`store_id\` text not null, \`email\` text not null, \`name\` text null);`);
    this.addSql(`create index \`customers_store_id_index\` on \`customers\` (\`store_id\`);`);

    this.addSql(`create table \`orders\` (\`id\` integer not null primary key autoincrement, \`store_id\` text not null, \`status\` text check (\`status\` in ('pending', 'paid', 'cancelled')) not null default 'pending', \`total_cents\` integer not null, \`customer_id\` integer not null, constraint \`orders_customer_id_foreign\` foreign key (\`customer_id\`) references \`customers\` (\`id\`));`);
    this.addSql(`create index \`orders_store_id_index\` on \`orders\` (\`store_id\`);`);
    this.addSql(`create index \`orders_customer_id_index\` on \`orders\` (\`customer_id\`);`);

    this.addSql(`create view \`store_sales\` as select store_id, status, count(*) as orders, sum(total_cents) as revenue_cents from orders group by store_id, status;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop view if exists \`store_sales\`;`);

    this.addSql(`drop table if exists \`relkit_audit_records\`;`);
    this.addSql(`drop table if exists \`customers\`;`);
    this.addSql(`drop table if exists \`orders\`;`);
  }

}
