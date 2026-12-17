/** The application's own Payment, on the table `payments`, which the import's must not touch. */
import { defineEntity } from "relkit/database";

export const Payment = defineEntity("Payment", (t) => ({ id: t.id(), note: t.string() }));
