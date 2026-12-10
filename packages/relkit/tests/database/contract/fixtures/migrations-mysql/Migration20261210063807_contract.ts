import { Migration } from "relkit/database/migrations";

export class Migration20261210063807_contract extends Migration {

  override name = 'Migration20261210063807_contract';

  override up(): void | Promise<void> {
    this.addSql(`create table \`contract_customers\` (\`id\` int unsigned not null auto_increment primary key, \`email\` varchar(255) not null, \`name\` varchar(120) null, \`active\` tinyint(1) not null default true, \`tier\` enum('free','paid') not null default 'free', \`created_at\` datetime not null, \`updated_at\` datetime not null) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`contract_customers\` add unique \`contract_customers_email_unique\` (\`email\`);`);

    this.addSql(`create table \`contract_orders\` (\`id\` int unsigned not null auto_increment primary key, \`organization_id\` varchar(255) not null, \`status\` enum('open','paid','cancelled') not null, \`total\` int not null, \`quantity\` int not null default 1, \`rate\` double null, \`amount\` numeric(10,0) null, \`serial\` bigint null, \`note\` text null, \`reference\` varchar(36) null, \`details\` json null, \`placed_on\` date null, \`placed_at\` datetime null, \`customer_id\` int unsigned not null) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`contract_orders\` add index \`contract_orders_customer_id_index\` (\`customer_id\`);`);

    this.addSql(`alter table \`contract_orders\` add constraint \`contract_orders_customer_id_foreign\` foreign key (\`customer_id\`) references \`contract_customers\` (\`id\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`contract_orders\` drop foreign key \`contract_orders_customer_id_foreign\`;`);

    this.addSql(`drop table if exists \`contract_customers\`;`);
    this.addSql(`drop table if exists \`contract_orders\`;`);
  }

}
