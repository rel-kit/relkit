/** Mounts the plans export, which calls moyasar through the payments folder. */
// #region import
import { plans } from "@acme/moyasar";
import { importService } from "relkit/services";

export const billing = importService(plans);
// #endregion import
