import runtimeActivationFingerprint from "./runtime-activation.json" with { type: "json" };
import { bindDescriptorIdentity as __relkit_bindDescriptorIdentity } from "relkit/host";
import { bindImportSiblings as __relkit_bindImportSiblings } from "relkit/services";
import { createGeneratedAgentFunction as __relkit_createGeneratedAgentFunction } from "relkit/agents";
import { bindFunctionEvents as __relkit_bindFunctionEvents } from "relkit/events";
import * as __relkit_module_0 from "../../relkit.config.ts";
import * as __relkit_module_1 from "../../src/routes/account/profile/route.ts";
import * as __relkit_module_2 from "../../src/routes/announcements/route.ts";
import * as __relkit_module_3 from "../../src/routes/database/users/route.ts";
import * as __relkit_module_4 from "../../src/routes/docs/[[...parts]]/route.ts";
import * as __relkit_module_5 from "../../src/routes/files/[...parts]/route.ts";
import * as __relkit_module_6 from "../../src/routes/middleware/order-auth.middleware.ts";
import * as __relkit_module_7 from "../../src/routes/middleware/payments-verify-signature.middleware.ts";
import * as __relkit_module_8 from "../../src/routes/orders/[orderId]/route.ts";
import * as __relkit_module_9 from "../../src/routes/orders/checkout/route.ts";
import * as __relkit_module_10 from "../../src/routes/orders/export/route.ts";
import * as __relkit_module_11 from "../../src/routes/orders/route.ts";
import * as __relkit_module_12 from "../../src/routes/orders/search/route.ts";
import * as __relkit_module_13 from "../../src/routes/payments/webhook/route.ts";
import * as __relkit_module_14 from "../../src/routes/reports/[reportId]/route.ts";
import * as __relkit_module_15 from "../../src/routes/stores/[storeId]/customers/revenue/route.ts";
import * as __relkit_module_16 from "../../src/routes/stores/[storeId]/orders/route.ts";
import * as __relkit_module_17 from "../../src/routes/stores/[storeId]/sales/route.ts";
import * as __relkit_module_18 from "../../src/routes/transforms/orders/normalize-id.transform.ts";
import * as __relkit_module_19 from "../../src/routes/uploads/route.ts";
import * as __relkit_module_20 from "../../src/services/account/functions/account-session.function.ts";
import * as __relkit_module_21 from "../../src/services/account/service.ts";
import * as __relkit_module_22 from "../../src/services/announcements/channels/announcements.channel.ts";
import * as __relkit_module_23 from "../../src/services/announcements/functions/get-announcements.function.ts";
import * as __relkit_module_24 from "../../src/services/announcements/functions/post-announcement.function.ts";
import * as __relkit_module_25 from "../../src/services/announcements/service.ts";
import * as __relkit_module_26 from "../../src/services/assets/buckets/assets.bucket.ts";
import * as __relkit_module_27 from "../../src/services/assets/functions/upload-assets.function.ts";
import * as __relkit_module_28 from "../../src/services/assets/service.ts";
import * as __relkit_module_29 from "../../src/services/auth/service.ts";
import * as __relkit_module_30 from "../../src/services/database/migrations/Migration20261206044933_initial.ts";
import * as __relkit_module_31 from "../../src/services/database/migrations/Migration20261209120912_stores.ts";
import * as __relkit_module_32 from "../../src/services/database/migrations/Migration20261217205218_payments.ts";
import * as __relkit_module_33 from "../../src/services/database/service.ts";
import * as __relkit_module_34 from "../../src/services/navigation/functions/browse-path.function.ts";
import * as __relkit_module_35 from "../../src/services/navigation/service.ts";
import * as __relkit_module_36 from "../../src/services/orders/agents/order-deep.agent.ts";
import * as __relkit_module_37 from "../../src/services/orders/agents/order-review.agent.ts";
import * as __relkit_module_38 from "../../src/services/orders/agents/order-support.agent.ts";
import * as __relkit_module_39 from "../../src/services/orders/buckets/agent-workspace.bucket.ts";
import * as __relkit_module_40 from "../../src/services/orders/cache/checkouts.cache.ts";
import * as __relkit_module_41 from "../../src/services/orders/cache/prices.cache.ts";
import * as __relkit_module_42 from "../../src/services/orders/cache/rate-limits.cache.ts";
import * as __relkit_module_43 from "../../src/services/orders/channels/order-updates.channel.ts";
import * as __relkit_module_44 from "../../src/services/orders/emails/order-receipt.email.ts";
import * as __relkit_module_45 from "../../src/services/orders/errors/order-not-found.error.ts";
import * as __relkit_module_46 from "../../src/services/orders/functions/authorize-order.function.ts";
import * as __relkit_module_47 from "../../src/services/orders/functions/checkout-customer.function.ts";
import * as __relkit_module_48 from "../../src/services/orders/functions/checkout.function.ts";
import * as __relkit_module_49 from "../../src/services/orders/functions/create-order.function.ts";
import * as __relkit_module_50 from "../../src/services/orders/functions/delete-order.function.ts";
import * as __relkit_module_51 from "../../src/services/orders/functions/get-order.function.ts";
import * as __relkit_module_52 from "../../src/services/orders/functions/mark-paid.function.ts";
import * as __relkit_module_53 from "../../src/services/orders/functions/search-orders.function.ts";
import * as __relkit_module_54 from "../../src/services/orders/functions/send-receipt.function.ts";
import * as __relkit_module_55 from "../../src/services/orders/functions/stream-order-report.function.ts";
import * as __relkit_module_56 from "../../src/services/orders/functions/update-order.function.ts";
import * as __relkit_module_57 from "../../src/services/orders/jobs/cleanup-orders.job.ts";
import * as __relkit_module_58 from "../../src/services/orders/jobs/export-orders.job.ts";
import * as __relkit_module_59 from "../../src/services/orders/pdfs/invoice.pdf.ts";
import * as __relkit_module_60 from "../../src/services/orders/service.ts";
import * as __relkit_module_61 from "../../src/services/orders/tasks/cleanup-orders.task.ts";
import * as __relkit_module_62 from "../../src/services/orders/tasks/export-orders.task.ts";
import * as __relkit_module_63 from "../../src/services/orders/tools/cancel-order.tool.ts";
import * as __relkit_module_64 from "../../src/services/orders/tools/lookup-order.tool.ts";
import * as __relkit_module_65 from "../../src/services/payments/service.ts";
import * as __relkit_module_66 from "../../src/services/receipts/buckets/receipts.bucket.ts";
import * as __relkit_module_67 from "../../src/services/receipts/errors/receipt-storage-unavailable.error.ts";
import * as __relkit_module_68 from "../../src/services/receipts/functions/send-receipt.function.ts";
import * as __relkit_module_69 from "../../src/services/receipts/service.ts";
import * as __relkit_module_70 from "../../src/services/sales/functions/customer-revenue.function.ts";
import * as __relkit_module_71 from "../../src/services/sales/functions/place-order.function.ts";
import * as __relkit_module_72 from "../../src/services/sales/functions/store-sales.function.ts";
import * as __relkit_module_73 from "../../src/services/sales/service.ts";
import * as __relkit_module_74 from "../../src/services/users/functions/database-users.function.ts";
import * as __relkit_module_75 from "../../src/services/users/service.ts";

__relkit_bindImportSiblings({ imports: [{ descriptor: __relkit_module_65["payments"], service: "payments" }] });
__relkit_bindDescriptorIdentity(__relkit_module_0["default"], "commerce-api");
__relkit_bindDescriptorIdentity(__relkit_module_1["routes"]["GET"], "route.get.account.profile");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["GET"], "route.get.announcements");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["POST"], "route.post.announcements");
__relkit_bindDescriptorIdentity(__relkit_module_3["routes"]["GET"], "route.get.database.users");
__relkit_bindDescriptorIdentity(__relkit_module_4["routes"]["GET"], "route.get.docs.optional-catch-all-parts");
__relkit_bindDescriptorIdentity(__relkit_module_5["routes"]["GET"], "route.get.files.catch-all-parts");
__relkit_bindDescriptorIdentity(__relkit_module_6["orderAuth"], "order-auth");
__relkit_bindDescriptorIdentity(__relkit_module_7["paymentsVerifySignature"], "payments-verify-signature");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["DELETE"], "route.delete.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["GET"], "route.get.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["HEAD"], "route.head.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["OPTIONS"], "route.options.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["PATCH"], "route.patch.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["PUT"], "route.put.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_9["routes"]["POST"], "route.post.orders.checkout");
__relkit_bindDescriptorIdentity(__relkit_module_10["routes"]["POST"], "orders.export");
__relkit_bindDescriptorIdentity(__relkit_module_11["routes"]["GET"], "route.get.orders");
__relkit_bindDescriptorIdentity(__relkit_module_11["routes"]["POST"], "route.post.orders");
__relkit_bindDescriptorIdentity(__relkit_module_12["routes"]["GET"], "route.get.orders.search");
__relkit_bindDescriptorIdentity(__relkit_module_13["routes"]["POST"], "route.post.payments.webhook");
__relkit_bindDescriptorIdentity(__relkit_module_14["routes"]["GET"], "route.get.reports.by-report-id");
__relkit_bindDescriptorIdentity(__relkit_module_15["routes"]["GET"], "route.get.stores.by-store-id.customers.revenue");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["POST"], "route.post.stores.by-store-id.orders");
__relkit_bindDescriptorIdentity(__relkit_module_17["routes"]["GET"], "route.get.stores.by-store-id.sales");
__relkit_bindDescriptorIdentity(__relkit_module_18["normalizeId"], "orders.normalize-id");
__relkit_bindDescriptorIdentity(__relkit_module_19["routes"]["POST"], "route.post.uploads");
__relkit_bindDescriptorIdentity(__relkit_module_20["accountSession"], "account.accountSession");
__relkit_bindDescriptorIdentity(__relkit_module_21["account"], "account");
__relkit_bindDescriptorIdentity(__relkit_module_22["feed"], "announcements.feed");
__relkit_bindDescriptorIdentity(__relkit_module_23["getAnnouncements"], "announcements.getAnnouncements");
__relkit_bindDescriptorIdentity(__relkit_module_24["postAnnouncement"], "announcements.postAnnouncement");
__relkit_bindDescriptorIdentity(__relkit_module_25["announcements"], "announcements");
__relkit_bindDescriptorIdentity(__relkit_module_26["objects"], "assets.objects");
__relkit_bindDescriptorIdentity(__relkit_module_27["uploadAssets"], "assets.uploadAssets");
__relkit_bindDescriptorIdentity(__relkit_module_28["assets"], "assets");
__relkit_bindDescriptorIdentity(__relkit_module_29["auth"], "auth");
__relkit_bindDescriptorIdentity(__relkit_module_33["database"], "database");
__relkit_bindDescriptorIdentity(__relkit_module_34["browsePath"], "navigation.browsePath");
__relkit_bindDescriptorIdentity(__relkit_module_35["navigation"], "navigation");
__relkit_bindDescriptorIdentity(__relkit_module_36["orderDeep"], "orders.order-deep");
__relkit_bindDescriptorIdentity(__relkit_module_36["orderDeep"]["backend"], "orders.agent-workspace");
__relkit_bindDescriptorIdentity(__relkit_module_36["orderDeep"]["subagents"][0], "inventory-specialist");
__relkit_bindDescriptorIdentity(__relkit_module_37["orderReview"], "orders.order-review");
__relkit_bindDescriptorIdentity(__relkit_module_38["orderSupport"], "orders.order-support");
__relkit_bindDescriptorIdentity(__relkit_module_39["agentWorkspace"], "orders.agent-workspace");
__relkit_bindDescriptorIdentity(__relkit_module_40["checkouts"], "orders.checkouts");
__relkit_bindDescriptorIdentity(__relkit_module_41["prices"], "orders.prices");
__relkit_bindDescriptorIdentity(__relkit_module_42["rateLimits"], "orders.rate-limits");
__relkit_bindDescriptorIdentity(__relkit_module_43["updates"], "orders.updates");
__relkit_bindDescriptorIdentity(__relkit_module_44["receipt"], "orders.receipt");
__relkit_bindDescriptorIdentity(__relkit_module_45["notFound"], "orders.not-found");
__relkit_bindDescriptorIdentity(__relkit_module_46["authorizeOrder"], "orders.authorizeOrder");
__relkit_bindDescriptorIdentity(__relkit_module_47["checkoutCustomer"], "orders.checkoutCustomer");
__relkit_bindDescriptorIdentity(__relkit_module_48["checkout"], "orders.checkout");
__relkit_bindDescriptorIdentity(__relkit_module_49["createOrder"], "orders.createOrder");
__relkit_bindDescriptorIdentity(__relkit_module_50["deleteOrder"], "orders.deleteOrder");
__relkit_bindDescriptorIdentity(__relkit_module_51["getOrder"], "orders.getOrder");
__relkit_bindDescriptorIdentity(__relkit_module_52["markPaid"], "orders.markPaid");
__relkit_bindDescriptorIdentity(__relkit_module_53["searchOrders"], "orders.searchOrders");
__relkit_bindDescriptorIdentity(__relkit_module_54["sendReceipt"], "orders.sendReceipt");
__relkit_bindDescriptorIdentity(__relkit_module_54["sendReceipt"]["errors"][0], "emails.send-failed");
__relkit_bindDescriptorIdentity(__relkit_module_55["streamOrderReport"], "orders.streamOrderReport");
__relkit_bindDescriptorIdentity(__relkit_module_56["updateOrder"], "orders.updateOrder");
__relkit_bindDescriptorIdentity(__relkit_module_57["cleanup"], "orders.cleanup");
__relkit_bindDescriptorIdentity(__relkit_module_58["exportOrders"], "orders.export-orders");
__relkit_bindDescriptorIdentity(__relkit_module_59["invoice"], "orders.invoice");
__relkit_bindDescriptorIdentity(__relkit_module_60["orders"], "orders");
__relkit_bindDescriptorIdentity(__relkit_module_61["cleanup"], "orders.cleanup");
__relkit_bindDescriptorIdentity(__relkit_module_62["exportOrders"], "orders.export-orders");
__relkit_bindDescriptorIdentity(__relkit_module_63["cancelOrder"], "orders.cancel-order");
__relkit_bindDescriptorIdentity(__relkit_module_64["lookupOrder"], "orders.lookup-order");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"], "payments");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["bucket:receipts"], "payments.receipts");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["cache:idempotency"], "payments.idempotency");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["error:declined"], "payments.declined");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["event:failed"], "payments.failed");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["event:paid"], "payments.paid");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["function:createPayment"], "payments.createPayment");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["function:getPayment"], "payments.getPayment");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["function:handleWebhook"], "payments.handleWebhook");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["function:refund"], "payments.refund");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["hook:getCustomer"], "payments.getCustomer");
__relkit_bindDescriptorIdentity(__relkit_module_65["payments"]["middleware:verifySignature"], "payments.verifySignature");
__relkit_bindDescriptorIdentity(__relkit_module_66["objects"], "receipts.objects");
__relkit_bindDescriptorIdentity(__relkit_module_67["storageUnavailable"], "receipts.storage-unavailable");
__relkit_bindDescriptorIdentity(__relkit_module_68["sendReceipt"], "receipts.sendReceipt");
__relkit_bindDescriptorIdentity(__relkit_module_69["receipts"], "receipts");
__relkit_bindDescriptorIdentity(__relkit_module_70["customerRevenue"], "sales.customerRevenue");
__relkit_bindDescriptorIdentity(__relkit_module_71["placeOrder"], "sales.placeOrder");
__relkit_bindDescriptorIdentity(__relkit_module_72["storeSales"], "sales.storeSales");
__relkit_bindDescriptorIdentity(__relkit_module_73["sales"], "sales");
__relkit_bindDescriptorIdentity(__relkit_module_74["databaseUsers"], "users.databaseUsers");
__relkit_bindDescriptorIdentity(__relkit_module_75["users"], "users");

export const manifestContractVersion = 11 as const;
export const manifestGeneratorVersion = 7 as const;
export const manifestGraphHash = "sha256:527aef19e62f3e423aaa5268ee3f6f80bbbb8e2ab4a33c1fa194f86f42d92bd7" as const;
export const runtimeIntegrationsPlanReference = { version: 1, fileName: "runtime-integrations.plan.json", graphHash: manifestGraphHash } as const;
export const runtimeManifest = {
  contractVersion: manifestContractVersion,
  generatorVersion: manifestGeneratorVersion,
  graphHash: manifestGraphHash,
  activationFingerprint: runtimeActivationFingerprint,
  functions: { "account.accountSession": __relkit_module_20["accountSession"].handler, "announcements.getAnnouncements": __relkit_module_23["getAnnouncements"].handler, "announcements.postAnnouncement": __relkit_module_24["postAnnouncement"].handler, "assets.uploadAssets": __relkit_module_27["uploadAssets"].handler, "navigation.browsePath": __relkit_module_34["browsePath"].handler, "orders.authorizeOrder": __relkit_module_46["authorizeOrder"].handler, "orders.checkout": __relkit_module_48["checkout"].handler, "orders.checkoutCustomer": __relkit_module_47["checkoutCustomer"].handler, "orders.createOrder": __relkit_module_49["createOrder"].handler, "orders.deleteOrder": __relkit_module_50["deleteOrder"].handler, "orders.getOrder": __relkit_module_51["getOrder"].handler, "orders.markPaid": __relkit_module_52["markPaid"].handler, "orders.searchOrders": __relkit_module_53["searchOrders"].handler, "orders.sendReceipt": __relkit_module_54["sendReceipt"].handler, "orders.streamOrderReport": __relkit_module_55["streamOrderReport"].handler, "orders.updateOrder": __relkit_module_56["updateOrder"].handler, "payments.createPayment": __relkit_module_65["payments"]["function:createPayment"].handler, "payments.getCustomer": __relkit_module_65["payments"]["hook:getCustomer"].handler, "payments.getPayment": __relkit_module_65["payments"]["function:getPayment"].handler, "payments.handleWebhook": __relkit_module_65["payments"]["function:handleWebhook"].handler, "payments.refund": __relkit_module_65["payments"]["function:refund"].handler, "receipts.sendReceipt": __relkit_module_68["sendReceipt"].handler, "relkit.agent.orders.order-deep.invoke": __relkit_createGeneratedAgentFunction("orders.order-deep"), "relkit.agent.orders.order-review.invoke": __relkit_createGeneratedAgentFunction("orders.order-review"), "relkit.agent.orders.order-support.invoke": __relkit_createGeneratedAgentFunction("orders.order-support"), "sales.customerRevenue": __relkit_module_70["customerRevenue"].handler, "sales.placeOrder": __relkit_module_71["placeOrder"].handler, "sales.storeSales": __relkit_module_72["storeSales"].handler, "users.databaseUsers": __relkit_module_74["databaseUsers"].handler },
  targets: { "account.accountSession": __relkit_module_20["accountSession"], "announcements.getAnnouncements": __relkit_module_23["getAnnouncements"], "announcements.postAnnouncement": __relkit_module_24["postAnnouncement"], "assets.uploadAssets": __relkit_module_27["uploadAssets"], "navigation.browsePath": __relkit_module_34["browsePath"], "orders.authorizeOrder": __relkit_module_46["authorizeOrder"], "orders.checkout": __relkit_module_48["checkout"], "orders.checkoutCustomer": __relkit_module_47["checkoutCustomer"], "orders.createOrder": __relkit_module_49["createOrder"], "orders.deleteOrder": __relkit_module_50["deleteOrder"], "orders.getOrder": __relkit_module_51["getOrder"], "orders.markPaid": __relkit_bindFunctionEvents(__relkit_module_52["markPaid"], __relkit_module_65["payments"]["event:paid"]), "orders.searchOrders": __relkit_module_53["searchOrders"], "orders.sendReceipt": __relkit_module_54["sendReceipt"], "orders.streamOrderReport": __relkit_module_55["streamOrderReport"], "orders.updateOrder": __relkit_module_56["updateOrder"], "payments.createPayment": __relkit_module_65["payments"]["function:createPayment"], "payments.getCustomer": __relkit_module_65["payments"]["hook:getCustomer"], "payments.getPayment": __relkit_module_65["payments"]["function:getPayment"], "payments.handleWebhook": __relkit_module_65["payments"]["function:handleWebhook"], "payments.refund": __relkit_module_65["payments"]["function:refund"], "receipts.sendReceipt": __relkit_module_68["sendReceipt"], "sales.customerRevenue": __relkit_module_70["customerRevenue"], "sales.placeOrder": __relkit_module_71["placeOrder"], "sales.storeSales": __relkit_module_72["storeSales"], "users.databaseUsers": __relkit_module_74["databaseUsers"] },
  agents: { "orders.order-deep": __relkit_module_36["orderDeep"], "orders.order-review": __relkit_module_37["orderReview"], "orders.order-support": __relkit_module_38["orderSupport"] },
  channels: { "announcements.feed": __relkit_module_22["feed"], "orders.updates": __relkit_module_43["updates"] },
  tools: { "orders.cancel-order": __relkit_module_63["cancelOrder"], "orders.lookup-order": __relkit_module_64["lookupOrder"] },
  routes: { "orders.export": __relkit_module_10["routes"]["POST"], "route.delete.orders.by-order-id": __relkit_module_8["routes"]["DELETE"], "route.get.account.profile": __relkit_module_1["routes"]["GET"], "route.get.announcements": __relkit_module_2["routes"]["GET"], "route.get.database.users": __relkit_module_3["routes"]["GET"], "route.get.docs.optional-catch-all-parts": __relkit_module_4["routes"]["GET"], "route.get.files.catch-all-parts": __relkit_module_5["routes"]["GET"], "route.get.orders": __relkit_module_11["routes"]["GET"], "route.get.orders.by-order-id": __relkit_module_8["routes"]["GET"], "route.get.orders.search": __relkit_module_12["routes"]["GET"], "route.get.reports.by-report-id": __relkit_module_14["routes"]["GET"], "route.get.stores.by-store-id.customers.revenue": __relkit_module_15["routes"]["GET"], "route.get.stores.by-store-id.sales": __relkit_module_17["routes"]["GET"], "route.head.orders.by-order-id": __relkit_module_8["routes"]["HEAD"], "route.options.orders.by-order-id": __relkit_module_8["routes"]["OPTIONS"], "route.patch.orders.by-order-id": __relkit_module_8["routes"]["PATCH"], "route.post.announcements": __relkit_module_2["routes"]["POST"], "route.post.orders": __relkit_module_11["routes"]["POST"], "route.post.orders.checkout": __relkit_module_9["routes"]["POST"], "route.post.payments.webhook": __relkit_module_13["routes"]["POST"], "route.post.stores.by-store-id.orders": __relkit_module_16["routes"]["POST"], "route.post.uploads": __relkit_module_19["routes"]["POST"], "route.put.orders.by-order-id": __relkit_module_8["routes"]["PUT"] },
  constants: {  },
  prompts: {  },
  services: { "account": __relkit_module_21["account"], "announcements": __relkit_module_25["announcements"], "assets": __relkit_module_28["assets"], "auth": __relkit_module_29["auth"], "database": __relkit_module_33["database"], "navigation": __relkit_module_35["navigation"], "orders": __relkit_module_60["orders"], "payments": __relkit_module_65["payments"], "receipts": __relkit_module_69["receipts"], "sales": __relkit_module_73["sales"], "users": __relkit_module_75["users"] },
  tasks: { "orders.cleanup": __relkit_module_61["cleanup"], "orders.export-orders": __relkit_module_62["exportOrders"] },
  jobs: { "orders.cleanup": __relkit_module_57["cleanup"], "orders.export-orders": __relkit_module_58["exportOrders"] },
  runtimeIntegrationsPlan: runtimeIntegrationsPlanReference,
  middleware: { "order-auth": __relkit_module_6["orderAuth"], "payments-verify-signature": __relkit_module_7["paymentsVerifySignature"], "payments.verifySignature": __relkit_module_65["payments"]["middleware:verifySignature"] },
  hooks: {  },
  requestTransforms: { "orders.normalize-id": __relkit_module_18["normalizeId"].schema },
  application: __relkit_module_0["default"],
  databaseMigrations: { "database": [{ name: "Migration20261206044933_initial", module: __relkit_module_30 }, { name: "Migration20261209120912_stores", module: __relkit_module_31 }, { name: "Migration20261217205218_payments", module: __relkit_module_32 }] },
  templates: { emails: { "orders.receipt": () => import("..\u002F..\u002Fsrc\u002Ftemplates\u002Femails\u002Forder-receipt.tsx") }, pdfs: { "orders.invoice": () => import("..\u002F..\u002Fsrc\u002Ftemplates\u002Fpdfs\u002Finvoice.tsx") } },
  emails: { "orders.receipt": __relkit_module_44["receipt"] },
  pdfs: { "orders.invoice": __relkit_module_59["invoice"] },
  events: { "payments.failed": __relkit_module_65["payments"]["event:failed"], "payments.paid": __relkit_module_65["payments"]["event:paid"] },
} as const;
