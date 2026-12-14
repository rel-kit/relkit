import { defineService } from "relkit";

export const receipts = defineService({ functions: ["receipts.send"] });
