/** Codes about authentication: route sessions and the Better Auth schema. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const authCodes = [
  {
    code: "RELKIT_ROUTE_AUTH_UNAVAILABLE",
    title: "A route requires a session, but the app has no Better Auth service",
    happened:
      'A route sets `auth: "required"`, and the application defines no Better Auth service, so no request could ever have a session. At run time such a route answers every request with 401.',
    fix: 'Add a Better Auth service with `defineBetterAuthService({ auth })`, or remove `auth: "required"` from the route.',
  },
  {
    code: "RELKIT_AUTH_SCHEMA_MISMATCH",
    title: "The database schema does not match the installed Better Auth release",
    happened:
      "Better Auth checks the database schema when it starts and found a missing table or column, or a required column it never writes, so every sign-up and sign-in would fail. A project created before Better Auth 1.7.7 declares a required `account.issuer` column that Better Auth 1.7.3 and later never write.",
    fix: "Run `relkit auth generate` if the Better Auth config changed, then `relkit db migrate up` to apply the pending migration. For `account.issuer`, remove the column and its index (see /docs/modules/auth/better-auth#remove-the-account-issuer-column).",
  },
  {
    code: "RELKIT_AUTH_FIELD_UNSUPPORTED",
    title: "A Better Auth field has a type no auth mapping rule covers",
    happened:
      "`relkit auth generate` maps each Better Auth field to one piece of entity code. A field of the config, or of a plugin it enables, has a type or delete rule with no rule, so the generator wrote nothing: no entities and no migration.",
    fix: "Change the field in the Better Auth config to a supported type (`string`, `number`, `boolean`, `date`, `json`, `string[]`, `number[]` or a list of values), then run `relkit auth generate` again.",
  },
  {
    code: "RELKIT_AUTH_CONFIG",
    title: "An auth command cannot find or load what it needs",
    happened:
      "`relkit auth generate`, `relkit add auth <plugin>` or `relkit remove auth <plugin>` found no Better Auth config (`better-auth.ts` beside an auth service), no database service of `relkit/database`, a config that does not load or brings its own database, or a plugin `better-auth/plugins` does not export. Nothing was written.",
    fix: "Follow the message: add the auth service with `relkit add auth`, add a database with `relkit add database`, fix the config so it loads, or name a plugin Better Auth exports. A config that sets its own `database` needs no generated entities.",
  },
  {
    code: "RELKIT_AUTH_ENTITIES_STALE",
    title: "The generated auth entities do not match the Better Auth config",
    happened:
      "`auth.entities.ts` records the hash of the Better Auth tables it was generated from. The config now enables a plugin, a field or a table the file lacks, or no longer has one it holds, so the database would not hold what Better Auth writes.",
    fix: "Run `relkit auth generate`: it rewrites the entities and creates the migration. Then run `relkit db migrate up`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
