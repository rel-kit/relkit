/** Declares the navigation service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const navigation = defineService({ functions: ["navigation.browsePath"] });
