/** The application's database: its own customers, and its own Payment beside the import's. */
import { defineDatabase } from "relkit/database";
import { Customer } from "./entities/customer.entity.js";
import { Payment } from "./entities/payment.entity.js";

export const database = defineDatabase({ entities: { customers: Customer, payments: Payment } });
