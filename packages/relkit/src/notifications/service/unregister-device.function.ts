/**
 * Removes a device. A page calls it after a sign-out, when there is no session, so the
 * installation ID alone is the permission, and the answer does not say whether it was a device.
 */
import { s } from "../../schema/index.js";
import { mountSettingsOf } from "../../services/import-context.js";
import { wakePushWorker } from "../push-wake.js";
import { databaseOf, usesDatabase } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { storeDeviceCalls } from "./device-calls.js";
import { installationId } from "./device-input.js";
import { entriesWith } from "./synced-entries.js";

export const unregisterDevice = defineServiceFunction({
  description: "Removes a device by its installation ID, so that no push reaches it.",
  input: s.object({ installationId }),
  output: s.object({}),
  dependencies: usesDatabase,
  handler: async (device, context) => {
    const settings = mountSettingsOf(context);
    const entries = entriesWith(settings, "groups");
    await databaseOf(context).transaction(async (database) => {
      const removed = await database.devices.delete({
        where: { installationId: device.installationId.toLowerCase() },
      });
      if (removed !== null)
        await storeDeviceCalls(database, entries, { left: [removed] }, context.time.now());
    });
    if (entries.length > 0) wakePushWorker(settings);
    return {};
  },
});
