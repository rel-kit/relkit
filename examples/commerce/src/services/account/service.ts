/** Declares the account service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const account = defineService({ functions: ["account.accountSession"] });
