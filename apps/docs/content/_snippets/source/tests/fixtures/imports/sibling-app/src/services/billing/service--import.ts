import { plans } from "@acme/moyasar";
import { importService } from "relkit/services";

export const billing = importService(plans);
