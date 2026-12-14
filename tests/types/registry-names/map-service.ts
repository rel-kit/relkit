/** A service that still maps its members, one of them a list-form function, as an app mid-migration has. */
import { defineService } from "relkit/services";
import { quote } from "./descriptors.js";

export const shop = defineService({ functions: { quote } });
