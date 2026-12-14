/** Exposes native session observation as the account boundary used by profile and session routes. */
import { defineService } from "relkit/services";

export const account = defineService({ functions: ["account.session"] });
