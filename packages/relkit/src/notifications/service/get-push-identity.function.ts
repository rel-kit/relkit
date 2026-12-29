/**
 * Tells a browser who it is at a provider that holds the devices (design D25), with a proof where the
 * entry signs one. The user is the session's, and a caller that names one is refused.
 */
import { failureOf } from "../../diagnostics/failure/index.js";
import { s } from "../../schema/index.js";
import { mountSettingsOf } from "../../services/import-context.js";
import { pushEntryFor } from "../configured-push.js";
import { identitySignerOf } from "../push-identity.js";
import { currentUserOf, failOf } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { exactFields } from "./exact-fields.js";
import { usedEntries } from "./synced-entries.js";

/** Named for the registry of no application, so it is not typed as one's name. */
const refusals = ["notifications.pushEntryUnclear"];

export const getPushIdentity = defineServiceFunction({
  description: "Gives the signed-in user's ID for a push provider, with a proof of it.",
  input: exactFields(
    s.object({
      adapter: s.string().min(1).max(255),
      connection: s.string().min(1).max(255).optional(),
    }),
    ["adapter", "connection"],
  ),
  output: s.object({
    userId: s.string(),
    token: s.string().optional(),
    expiresAt: s.string().optional(),
  }),
  errors: refusals as [],
  handler: async ({ adapter, connection }, context) => {
    const userId = await currentUserOf(context);
    const settings = mountSettingsOf(context);
    const entries = usedEntries(settings).filter(
      (entry) =>
        entry.adapter === adapter && (connection === undefined || entry.key === connection),
    );
    const selected = pushEntryFor(settings, {});
    const entry =
      entries.length === 1 ? entries[0] : entries.find(({ key }) => key === selected?.key);
    if (entry === undefined)
      return failOf(context)("notifications.pushEntryUnclear", { adapter, found: entries.length });

    const sign = identitySignerOf(settings, entry.key);
    const identity = await sign?.(userId).catch((cause: Error) => {
      // The failure of a function is recorded without its message, which the owner needs here.
      const failure = failureOf(cause);
      context.log.error(cause.message, {
        ...(failure === undefined ? {} : { code: failure.code, fix: failure.fix?.text }),
      });
      throw cause;
    });
    if (identity === undefined) return { userId };
    return { userId, token: identity.token, expiresAt: identity.expiresAt.toISOString() };
  },
});
