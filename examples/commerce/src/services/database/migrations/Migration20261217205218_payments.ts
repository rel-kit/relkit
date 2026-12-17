import { Migration } from "relkit/database/migrations";

export class Migration20261217205218_payments extends Migration {

  override name = 'Migration20261217205218_payments';

  override up(): void | Promise<void> {
    this.addSql(`create table \`payments_payments\` (\`id\` integer not null primary key autoincrement, \`moyasar_id\` text not null, \`order_id\` text not null, \`amount\` integer not null, \`currency\` text not null, \`status\` text check (\`status\` in ('initiated', 'paid', 'failed', 'refunded')) not null default 'initiated');`);
    this.addSql(`create unique index \`payments_payments_moyasar_id_unique\` on \`payments_payments\` (\`moyasar_id\`);`);
    this.addSql(`create index \`payments_payments_order_id_index\` on \`payments_payments\` (\`order_id\`);`);

    this.addSql(`create table \`payments_webhook_events\` (\`id\` integer not null primary key autoincrement, \`event_id\` text not null, \`type\` text not null, \`moyasar_id\` text not null);`);
    this.addSql(`create unique index \`payments_webhook_events_event_id_unique\` on \`payments_webhook_events\` (\`event_id\`);`);
    this.addSql(`create index \`payments_webhook_events_moyasar_id_index\` on \`payments_webhook_events\` (\`moyasar_id\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists \`payments_payments\`;`);
    this.addSql(`drop table if exists \`payments_webhook_events\`;`);
  }

}
