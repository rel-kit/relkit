/** Exports plans beside moyasar. */
import { exportService } from "relkit/services";
import { plans } from "./service.js";

export default exportService(plans, { description: "Charges a plan every month." });
