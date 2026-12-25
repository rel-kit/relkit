import { Migration } from "relkit/database/migrations";

export class Migration20261225051907_notifications extends Migration {

  override name = 'Migration20261225051907_notifications';

  override up(): void | Promise<void> {
    this.addSql(`create table \`notifications_deliveries\` (\`id\` text not null primary key, \`kind\` text check (\`kind\` in ('push', 'join', 'leave', 'forget', 'cancel')) not null, \`item_id\` text null, \`user_id\` text not null, \`device_id\` text null, \`connection\` text not null, \`target\` json null, \`message\` json null, \`state\` text check (\`state\` in ('pending', 'sending', 'sent', 'skipped', 'expired', 'failed', 'cancelled')) not null, \`attempts\` integer not null default 0, \`next_at\` datetime not null, \`expires_at\` datetime null, \`lease_owner\` text null, \`lease_until\` datetime null, \`provider_id\` text null, \`last_error\` text null, \`created_at\` datetime not null, \`finished_at\` datetime null);`);
    this.addSql(`create index \`notifications_deliveries_connection_state_next_at_index\` on \`notifications_deliveries\` (\`connection\`, \`state\`, \`next_at\`);`);
    this.addSql(`create index \`notifications_deliveries_item_id_index\` on \`notifications_deliveries\` (\`item_id\`);`);
    this.addSql(`create index \`notifications_deliveries_user_id_index\` on \`notifications_deliveries\` (\`user_id\`);`);
    this.addSql(`create index \`notifications_deliveries_finished_at_index\` on \`notifications_deliveries\` (\`finished_at\`);`);

    this.addSql(`create table \`notifications_devices\` (\`id\` text not null primary key, \`installation_id\` text not null, \`user_id\` text not null, \`adapter\` text not null, \`platform\` text check (\`platform\` in ('web', 'ios', 'android')) not null, \`address_kind\` text check (\`address_kind\` in ('token', 'fid')) not null, \`address\` text not null, \`address_hash\` text not null, \`locale\` text null, \`created_at\` datetime not null, \`last_seen_at\` datetime not null);`);
    this.addSql(`create unique index \`notifications_devices_installation_id_unique\` on \`notifications_devices\` (\`installation_id\`);`);
    this.addSql(`create index \`notifications_devices_user_id_index\` on \`notifications_devices\` (\`user_id\`);`);
    this.addSql(`create unique index \`notifications_devices_address_hash_unique\` on \`notifications_devices\` (\`address_hash\`);`);
    this.addSql(`create index \`notifications_devices_last_seen_at_index\` on \`notifications_devices\` (\`last_seen_at\`);`);

    this.addSql(`create table \`notifications_items\` (\`id\` text not null primary key, \`user_id\` text not null, \`notification\` text not null, \`title\` text not null, \`body\` text null, \`url\` text null, \`image_url\` text null, \`data\` json null, \`idempotency_key\` text null, \`repeated_at\` datetime null, \`inbox\` integer not null, \`created_at\` datetime not null, \`seen_at\` datetime null, \`read_at\` datetime null, \`archived_at\` datetime null);`);
    this.addSql(`create index \`notifications_items_user_id_inbox_archived_at_created_at_id_index\` on \`notifications_items\` (\`user_id\`, \`inbox\`, \`archived_at\`, \`created_at\`, \`id\`);`);
    this.addSql(`create index \`notifications_items_created_at_index\` on \`notifications_items\` (\`created_at\`);`);
    this.addSql(`create unique index \`notifications_items_notification_user_id_idempotency_key_unique\` on \`notifications_items\` (\`notification\`, \`user_id\`, \`idempotency_key\`);`);

    this.addSql(`create table \`notifications_memberships\` (\`id\` text not null primary key, \`user_id\` text not null, \`group_name\` text not null, \`created_at\` datetime not null);`);
    this.addSql(`create index \`notifications_memberships_group_name_index\` on \`notifications_memberships\` (\`group_name\`);`);
    this.addSql(`create unique index \`notifications_memberships_user_id_group_name_unique\` on \`notifications_memberships\` (\`user_id\`, \`group_name\`);`);

    this.addSql(`create table \`notifications_preferences\` (\`id\` text not null primary key, \`user_id\` text not null, \`notification\` text not null, \`channel\` text check (\`channel\` in ('inbox', 'push')) not null, \`enabled\` integer not null);`);
    this.addSql(`create unique index \`notifications_preferences_user_id_notification_channel_unique\` on \`notifications_preferences\` (\`user_id\`, \`notification\`, \`channel\`);`);

    this.addSql(`alter table \`orders\` add column \`shipped_at\` datetime null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists \`notifications_deliveries\`;`);
    this.addSql(`drop table if exists \`notifications_devices\`;`);
    this.addSql(`drop table if exists \`notifications_items\`;`);
    this.addSql(`drop table if exists \`notifications_memberships\`;`);
    this.addSql(`drop table if exists \`notifications_preferences\`;`);

    this.addSql(`alter table \`orders\` drop column \`shipped_at\`;`);
  }

}
