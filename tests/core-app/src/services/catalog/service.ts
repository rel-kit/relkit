/** Exposes the cached prices. */
import { defineService } from "relkit/services";
import dropPrice from "./functions/drop-price.function.js";
import getPrice from "./functions/get-price.function.js";
import setPrice from "./functions/set-price.function.js";

export default defineService({ functions: { dropPrice, getPrice, setPrice } });
