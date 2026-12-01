/** Declares the database service boundary without acquiring native clients. */
import { sql } from "drizzle-orm";
import { defineDrizzleService } from "@relkit/drizzle";
import { openSqliteDatabase } from "@relkit/drizzle/sqlite";
import * as schema from "./schema/index.js";

/** Better Auth's tables as `schema/auth.ts` declares them; Better Auth checks them when auth starts. */
const AUTH_TABLES = [
  "create table if not exists user (id text primary key, name text not null, email text not null unique, emailVerified integer not null, image text, createdAt integer not null, updatedAt integer not null)",
  "create table if not exists session (id text primary key, expiresAt integer not null, token text not null unique, ipAddress text, userAgent text, userId text not null, createdAt integer not null, updatedAt integer not null)",
  "create table if not exists account (id text primary key, accountId text not null, providerId text not null, userId text not null, accessToken text, refreshToken text, idToken text, accessTokenExpiresAt integer, refreshTokenExpiresAt integer, scope text, password text, createdAt integer not null, updatedAt integer not null)",
  "create table if not exists verification (id text primary key, identifier text not null, value text not null, expiresAt integer not null, createdAt integer not null, updatedAt integer not null)",
];

export default defineDrizzleService({
  schema,
  client: async ({ env }) => {
    const database = await openSqliteDatabase(env.DATABASE_PATH);
    await database.run(
      sql`create table if not exists users (id integer primary key autoincrement, email text not null unique)`,
    );
    await database.run(
      sql`create table if not exists announcements (id integer primary key autoincrement, message text not null, created_at text not null)`,
    );
    for (const statement of AUTH_TABLES) await database.run(sql.raw(statement));
    return database;
  },
  dispose: (database) => database.$client.close(),
});
