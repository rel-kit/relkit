import { defineRoute } from "relkit/routes";
import { orders } from "../../../services/orders/service.js";

export const GET = defineRoute({ target: orders.getOrder });
export const DELETE = defineRoute({ target: orders.deleteOrder, successStatus: 202 });
export const POST = defineRoute({ handler: () => new Response("ok") });
