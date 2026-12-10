import { Migration } from "relkit/database/migrations";

export class Migration20261210063649_contract extends Migration {

  override name = 'Migration20261210063649_contract';

  override up(): void | Promise<void> {
    this.addSql(`create table "contract_customers" ("id" serial primary key, "email" varchar(255) not null, "name" varchar(120) null, "active" boolean not null default true, "tier" text not null default 'free', "created_at" timestamptz not null, "updated_at" timestamptz not null);`);
    this.addSql(`alter table "contract_customers" add constraint "contract_customers_email_unique" unique ("email");`);

    this.addSql(`create table "contract_orders" ("id" serial primary key, "organization_id" varchar(255) not null, "status" text not null, "total" int not null, "quantity" int not null default 1, "rate" double precision null, "amount" numeric(10,0) null, "serial" bigint null, "note" text null, "reference" uuid null, "details" jsonb null, "placed_on" date null, "placed_at" timestamptz null, "customer_id" int not null);`);

    this.addSql(`alter table "contract_customers" add constraint "contract_customers_tier_check" check ("tier" in ('free', 'paid'));`);

    this.addSql(`alter table "contract_orders" add constraint "contract_orders_customer_id_foreign" foreign key ("customer_id") references "contract_customers" ("id");`);
    this.addSql(`alter table "contract_orders" add constraint "contract_orders_status_check" check ("status" in ('open', 'paid', 'cancelled'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "contract_orders" drop constraint "contract_orders_customer_id_foreign";`);

    this.addSql(`drop table if exists "contract_customers" cascade;`);
    this.addSql(`drop table if exists "contract_orders" cascade;`);
  }

}
