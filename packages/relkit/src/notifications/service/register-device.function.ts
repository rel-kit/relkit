/** Registers the device a user reads on, so that pushes reach it. */
import { mountSettingsOf } from "../../services/import-context.js";
import { s } from "../../schema/index.js";
import { pushEntriesOf, takesAddress } from "../configured-push.js";
import { wakePushWorker } from "../push-wake.js";
import { currentUserOf, databaseOf, failOf, usesDatabase } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { deviceInput } from "./device-input.js";
import { storeDevice } from "./store-device.js";
import { entriesWith } from "./synced-entries.js";

/** Named for the registry of no application, so it is not typed as one's name. */
const refusals = ["notifications.deviceNotAccepted"];

export const registerDevice = defineServiceFunction({
  description: "Registers a device of the signed-in user for pushes, or says it was seen again.",
  input: deviceInput,
  output: s.object({}),
  errors: refusals as [],
  dependencies: usesDatabase,
  handler: async (device, context) => {
    const userId = await currentUserOf(context);
    const { adapter, address } = device;
    const settings = mountSettingsOf(context);
    const accepted = pushEntriesOf(settings).some(
      (entry) => entry.adapter === adapter && takesAddress(entry, address.kind),
    );
    if (!accepted)
      return failOf(context)("notifications.deviceNotAccepted", { adapter, kind: address.kind });
    const entries = entriesWith(settings, "groups");
    await storeDevice(databaseOf(context), userId, device, context.time.now(), entries);
    if (entries.length > 0) wakePushWorker(settings);
    return {};
  },
});
