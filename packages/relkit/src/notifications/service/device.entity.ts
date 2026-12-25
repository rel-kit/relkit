/** One installation of the application that takes pushes, with its address at the provider. */
import { defineEntity } from "../../database/define-entity.js";
import { exactString } from "../../database/fields.js";

export const Device = defineEntity(
  "Device",
  (t) => ({
    id: t.id("uuid"),
    installationId: exactString().unique(),
    userId: exactString().index(),
    adapter: exactString(),
    platform: t.enum(["web", "ios", "android"]),
    addressKind: t.enum(["token", "fid"]),
    address: t.text(),
    // SHA-256 in hexadecimal: MySQL cannot index the address itself.
    addressHash: exactString({ length: 64 }).unique(),
    locale: t.string().nullable(),
    createdAt: t.datetime(),
    lastSeenAt: t.datetime().index(),
  }),
  { table: "devices" },
);
