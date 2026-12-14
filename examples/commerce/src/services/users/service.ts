/** Declares the users service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const users = defineService({ functions: ["users.databaseUsers"] });
