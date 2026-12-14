/** Declares the assets service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const assets = defineService({ functions: ["assets.uploadAssets"] });
