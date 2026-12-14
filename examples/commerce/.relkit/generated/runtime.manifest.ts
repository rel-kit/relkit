import runtimeActivationFingerprint from "./runtime-activation.json" with { type: "json" };
import { bindDescriptorIdentity as __relkit_bindDescriptorIdentity } from "relkit/host";
import { createGeneratedAgentFunction as __relkit_createGeneratedAgentFunction } from "relkit/agents";
import * as __relkit_module_0 from "../../relkit.config.ts";
import * as __relkit_module_1 from "../../src/routes/account/profile/route.ts";
import * as __relkit_module_2 from "../../src/routes/announcements/route.ts";
import * as __relkit_module_3 from "../../src/routes/database/users/route.ts";
import * as __relkit_module_4 from "../../src/routes/docs/[[...parts]]/route.ts";
import * as __relkit_module_5 from "../../src/routes/files/[...parts]/route.ts";
import * as __relkit_module_6 from "../../src/routes/middleware/order-auth.middleware.ts";
import * as __relkit_module_7 from "../../src/routes/orders/[orderId]/route.ts";
import * as __relkit_module_8 from "../../src/routes/orders/export/route.ts";
import * as __relkit_module_9 from "../../src/routes/orders/route.ts";
import * as __relkit_module_10 from "../../src/routes/orders/search/route.ts";
import * as __relkit_module_11 from "../../src/routes/reports/[reportId]/route.ts";
import * as __relkit_module_12 from "../../src/routes/stores/[storeId]/customers/revenue/route.ts";
import * as __relkit_module_13 from "../../src/routes/stores/[storeId]/orders/route.ts";
import * as __relkit_module_14 from "../../src/routes/stores/[storeId]/sales/route.ts";
import * as __relkit_module_15 from "../../src/routes/transforms/orders/normalize-id.transform.ts";
import * as __relkit_module_16 from "../../src/routes/uploads/route.ts";
import * as __relkit_module_17 from "../../src/services/account/functions/account-session.function.ts";
import * as __relkit_module_18 from "../../src/services/account/service.ts";
import * as __relkit_module_19 from "../../src/services/announcements/channels/announcements.channel.ts";
import * as __relkit_module_20 from "../../src/services/announcements/functions/get-announcements.function.ts";
import * as __relkit_module_21 from "../../src/services/announcements/functions/post-announcement.function.ts";
import * as __relkit_module_22 from "../../src/services/announcements/service.ts";
import * as __relkit_module_23 from "../../src/services/assets/buckets/assets.bucket.ts";
import * as __relkit_module_24 from "../../src/services/assets/functions/upload-assets.function.ts";
import * as __relkit_module_25 from "../../src/services/assets/service.ts";
import * as __relkit_module_26 from "../../src/services/auth/service.ts";
import * as __relkit_module_27 from "../../src/services/database/migrations/Migration20261206044933_initial.ts";
import * as __relkit_module_28 from "../../src/services/database/migrations/Migration20261209120912_stores.ts";
import * as __relkit_module_29 from "../../src/services/database/service.ts";
import * as __relkit_module_30 from "../../src/services/navigation/functions/browse-path.function.ts";
import * as __relkit_module_31 from "../../src/services/navigation/service.ts";
import * as __relkit_module_32 from "../../src/services/orders/agents/order-deep.agent.ts";
import * as __relkit_module_33 from "../../src/services/orders/agents/order-review.agent.ts";
import * as __relkit_module_34 from "../../src/services/orders/agents/order-support.agent.ts";
import * as __relkit_module_35 from "../../src/services/orders/buckets/agent-workspace.bucket.ts";
import * as __relkit_module_36 from "../../src/services/orders/cache/prices.cache.ts";
import * as __relkit_module_37 from "../../src/services/orders/cache/rate-limits.cache.ts";
import * as __relkit_module_38 from "../../src/services/orders/channels/order-updates.channel.ts";
import * as __relkit_module_39 from "../../src/services/orders/emails/order-receipt.email.ts";
import * as __relkit_module_40 from "../../src/services/orders/errors/order-not-found.error.ts";
import * as __relkit_module_41 from "../../src/services/orders/functions/authorize-order.function.ts";
import * as __relkit_module_42 from "../../src/services/orders/functions/create-order.function.ts";
import * as __relkit_module_43 from "../../src/services/orders/functions/delete-order.function.ts";
import * as __relkit_module_44 from "../../src/services/orders/functions/get-order.function.ts";
import * as __relkit_module_45 from "../../src/services/orders/functions/search-orders.function.ts";
import * as __relkit_module_46 from "../../src/services/orders/functions/send-receipt.function.ts";
import * as __relkit_module_47 from "../../src/services/orders/functions/stream-order-report.function.ts";
import * as __relkit_module_48 from "../../src/services/orders/functions/update-order.function.ts";
import * as __relkit_module_49 from "../../src/services/orders/jobs/cleanup-orders.job.ts";
import * as __relkit_module_50 from "../../src/services/orders/jobs/export-orders.job.ts";
import * as __relkit_module_51 from "../../src/services/orders/pdfs/invoice.pdf.ts";
import * as __relkit_module_52 from "../../src/services/orders/service.ts";
import * as __relkit_module_53 from "../../src/services/orders/tasks/cleanup-orders.task.ts";
import * as __relkit_module_54 from "../../src/services/orders/tasks/export-orders.task.ts";
import * as __relkit_module_55 from "../../src/services/orders/tools/cancel-order.tool.ts";
import * as __relkit_module_56 from "../../src/services/orders/tools/lookup-order.tool.ts";
import * as __relkit_module_57 from "../../src/services/receipts/buckets/receipts.bucket.ts";
import * as __relkit_module_58 from "../../src/services/receipts/errors/receipt-storage-unavailable.error.ts";
import * as __relkit_module_59 from "../../src/services/receipts/functions/send-receipt.function.ts";
import * as __relkit_module_60 from "../../src/services/receipts/service.ts";
import * as __relkit_module_61 from "../../src/services/sales/functions/customer-revenue.function.ts";
import * as __relkit_module_62 from "../../src/services/sales/functions/place-order.function.ts";
import * as __relkit_module_63 from "../../src/services/sales/functions/store-sales.function.ts";
import * as __relkit_module_64 from "../../src/services/sales/service.ts";
import * as __relkit_module_65 from "../../src/services/users/functions/database-users.function.ts";
import * as __relkit_module_66 from "../../src/services/users/service.ts";

__relkit_bindDescriptorIdentity(__relkit_module_0["default"], "commerce-api");
__relkit_bindDescriptorIdentity(__relkit_module_1["routes"]["GET"], "route.get.account.profile");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["GET"], "route.get.announcements");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["POST"], "route.post.announcements");
__relkit_bindDescriptorIdentity(__relkit_module_3["routes"]["GET"], "route.get.database.users");
__relkit_bindDescriptorIdentity(__relkit_module_4["routes"]["GET"], "route.get.docs.optional-catch-all-parts");
__relkit_bindDescriptorIdentity(__relkit_module_5["routes"]["GET"], "route.get.files.catch-all-parts");
__relkit_bindDescriptorIdentity(__relkit_module_6["orderAuth"], "order-auth");
__relkit_bindDescriptorIdentity(__relkit_module_7["routes"]["DELETE"], "route.delete.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_7["routes"]["GET"], "route.get.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_7["routes"]["HEAD"], "route.head.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_7["routes"]["OPTIONS"], "route.options.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_7["routes"]["PATCH"], "route.patch.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_7["routes"]["PUT"], "route.put.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["POST"], "orders.export");
__relkit_bindDescriptorIdentity(__relkit_module_9["routes"]["GET"], "route.get.orders");
__relkit_bindDescriptorIdentity(__relkit_module_9["routes"]["POST"], "route.post.orders");
__relkit_bindDescriptorIdentity(__relkit_module_10["routes"]["GET"], "route.get.orders.search");
__relkit_bindDescriptorIdentity(__relkit_module_11["routes"]["GET"], "route.get.reports.by-report-id");
__relkit_bindDescriptorIdentity(__relkit_module_12["routes"]["GET"], "route.get.stores.by-store-id.customers.revenue");
__relkit_bindDescriptorIdentity(__relkit_module_13["routes"]["POST"], "route.post.stores.by-store-id.orders");
__relkit_bindDescriptorIdentity(__relkit_module_14["routes"]["GET"], "route.get.stores.by-store-id.sales");
__relkit_bindDescriptorIdentity(__relkit_module_15["normalizeId"], "orders.normalize-id");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["POST"], "route.post.uploads");
__relkit_bindDescriptorIdentity(__relkit_module_17["accountSession"], "account.accountSession");
__relkit_bindDescriptorIdentity(__relkit_module_18["account"], "account");
__relkit_bindDescriptorIdentity(__relkit_module_19["feed"], "announcements.feed");
__relkit_bindDescriptorIdentity(__relkit_module_20["getAnnouncements"], "announcements.getAnnouncements");
__relkit_bindDescriptorIdentity(__relkit_module_21["postAnnouncement"], "announcements.postAnnouncement");
__relkit_bindDescriptorIdentity(__relkit_module_22["announcements"], "announcements");
__relkit_bindDescriptorIdentity(__relkit_module_23["objects"], "assets.objects");
__relkit_bindDescriptorIdentity(__relkit_module_24["uploadAssets"], "assets.uploadAssets");
__relkit_bindDescriptorIdentity(__relkit_module_25["assets"], "assets");
__relkit_bindDescriptorIdentity(__relkit_module_26["auth"], "auth");
__relkit_bindDescriptorIdentity(__relkit_module_29["database"], "database");
__relkit_bindDescriptorIdentity(__relkit_module_30["browsePath"], "navigation.browsePath");
__relkit_bindDescriptorIdentity(__relkit_module_31["navigation"], "navigation");
__relkit_bindDescriptorIdentity(__relkit_module_32["orderDeep"], "orders.order-deep");
__relkit_bindDescriptorIdentity(__relkit_module_32["orderDeep"]["backend"], "orders.agent-workspace");
__relkit_bindDescriptorIdentity(__relkit_module_32["orderDeep"]["subagents"][0], "inventory-specialist");
__relkit_bindDescriptorIdentity(__relkit_module_33["orderReview"], "orders.order-review");
__relkit_bindDescriptorIdentity(__relkit_module_34["orderSupport"], "orders.order-support");
__relkit_bindDescriptorIdentity(__relkit_module_35["agentWorkspace"], "orders.agent-workspace");
__relkit_bindDescriptorIdentity(__relkit_module_36["prices"], "orders.prices");
__relkit_bindDescriptorIdentity(__relkit_module_37["rateLimits"], "orders.rate-limits");
__relkit_bindDescriptorIdentity(__relkit_module_38["updates"], "orders.updates");
__relkit_bindDescriptorIdentity(__relkit_module_39["receipt"], "orders.receipt");
__relkit_bindDescriptorIdentity(__relkit_module_40["notFound"], "orders.not-found");
__relkit_bindDescriptorIdentity(__relkit_module_41["authorizeOrder"], "orders.authorizeOrder");
__relkit_bindDescriptorIdentity(__relkit_module_42["createOrder"], "orders.createOrder");
__relkit_bindDescriptorIdentity(__relkit_module_43["deleteOrder"], "orders.deleteOrder");
__relkit_bindDescriptorIdentity(__relkit_module_44["getOrder"], "orders.getOrder");
__relkit_bindDescriptorIdentity(__relkit_module_45["searchOrders"], "orders.searchOrders");
__relkit_bindDescriptorIdentity(__relkit_module_46["sendReceipt"], "orders.sendReceipt");
__relkit_bindDescriptorIdentity(__relkit_module_46["sendReceipt"]["errors"][0], "emails.send-failed");
__relkit_bindDescriptorIdentity(__relkit_module_47["streamOrderReport"], "orders.streamOrderReport");
__relkit_bindDescriptorIdentity(__relkit_module_48["updateOrder"], "orders.updateOrder");
__relkit_bindDescriptorIdentity(__relkit_module_49["cleanup"], "orders.cleanup");
__relkit_bindDescriptorIdentity(__relkit_module_50["exportOrders"], "orders.export-orders");
__relkit_bindDescriptorIdentity(__relkit_module_51["invoice"], "orders.invoice");
__relkit_bindDescriptorIdentity(__relkit_module_52["orders"], "orders");
__relkit_bindDescriptorIdentity(__relkit_module_53["cleanup"], "orders.cleanup");
__relkit_bindDescriptorIdentity(__relkit_module_54["exportOrders"], "orders.export-orders");
__relkit_bindDescriptorIdentity(__relkit_module_55["cancelOrder"], "orders.cancel-order");
__relkit_bindDescriptorIdentity(__relkit_module_56["lookupOrder"], "orders.lookup-order");
__relkit_bindDescriptorIdentity(__relkit_module_57["objects"], "receipts.objects");
__relkit_bindDescriptorIdentity(__relkit_module_58["storageUnavailable"], "receipts.storage-unavailable");
__relkit_bindDescriptorIdentity(__relkit_module_59["sendReceipt"], "receipts.sendReceipt");
__relkit_bindDescriptorIdentity(__relkit_module_60["receipts"], "receipts");
__relkit_bindDescriptorIdentity(__relkit_module_61["customerRevenue"], "sales.customerRevenue");
__relkit_bindDescriptorIdentity(__relkit_module_62["placeOrder"], "sales.placeOrder");
__relkit_bindDescriptorIdentity(__relkit_module_63["storeSales"], "sales.storeSales");
__relkit_bindDescriptorIdentity(__relkit_module_64["sales"], "sales");
__relkit_bindDescriptorIdentity(__relkit_module_65["databaseUsers"], "users.databaseUsers");
__relkit_bindDescriptorIdentity(__relkit_module_66["users"], "users");

export const manifestContractVersion = 11 as const;
export const manifestGeneratorVersion = 7 as const;
export const manifestGraphHash = "sha256:a7b74491fd1c28f93cc1db705f3ab7946b25ca2bfbdf36bfbbb0a064842bbab7" as const;
export const runtimeIntegrationsPlanReference = { version: 1, fileName: "runtime-integrations.plan.json", graphHash: manifestGraphHash } as const;
export const runtimeManifest = {
  contractVersion: manifestContractVersion,
  generatorVersion: manifestGeneratorVersion,
  graphHash: manifestGraphHash,
  activationFingerprint: runtimeActivationFingerprint,
  functions: { "account.accountSession": __relkit_module_17["accountSession"].handler, "announcements.getAnnouncements": __relkit_module_20["getAnnouncements"].handler, "announcements.postAnnouncement": __relkit_module_21["postAnnouncement"].handler, "assets.uploadAssets": __relkit_module_24["uploadAssets"].handler, "navigation.browsePath": __relkit_module_30["browsePath"].handler, "orders.authorizeOrder": __relkit_module_41["authorizeOrder"].handler, "orders.createOrder": __relkit_module_42["createOrder"].handler, "orders.deleteOrder": __relkit_module_43["deleteOrder"].handler, "orders.getOrder": __relkit_module_44["getOrder"].handler, "orders.searchOrders": __relkit_module_45["searchOrders"].handler, "orders.sendReceipt": __relkit_module_46["sendReceipt"].handler, "orders.streamOrderReport": __relkit_module_47["streamOrderReport"].handler, "orders.updateOrder": __relkit_module_48["updateOrder"].handler, "receipts.sendReceipt": __relkit_module_59["sendReceipt"].handler, "relkit.agent.orders.order-deep.invoke": __relkit_createGeneratedAgentFunction("orders.order-deep"), "relkit.agent.orders.order-review.invoke": __relkit_createGeneratedAgentFunction("orders.order-review"), "relkit.agent.orders.order-support.invoke": __relkit_createGeneratedAgentFunction("orders.order-support"), "sales.customerRevenue": __relkit_module_61["customerRevenue"].handler, "sales.placeOrder": __relkit_module_62["placeOrder"].handler, "sales.storeSales": __relkit_module_63["storeSales"].handler, "users.databaseUsers": __relkit_module_65["databaseUsers"].handler },
  targets: { "account.accountSession": __relkit_module_17["accountSession"], "announcements.getAnnouncements": __relkit_module_20["getAnnouncements"], "announcements.postAnnouncement": __relkit_module_21["postAnnouncement"], "assets.uploadAssets": __relkit_module_24["uploadAssets"], "navigation.browsePath": __relkit_module_30["browsePath"], "orders.authorizeOrder": __relkit_module_41["authorizeOrder"], "orders.createOrder": __relkit_module_42["createOrder"], "orders.deleteOrder": __relkit_module_43["deleteOrder"], "orders.getOrder": __relkit_module_44["getOrder"], "orders.searchOrders": __relkit_module_45["searchOrders"], "orders.sendReceipt": __relkit_module_46["sendReceipt"], "orders.streamOrderReport": __relkit_module_47["streamOrderReport"], "orders.updateOrder": __relkit_module_48["updateOrder"], "receipts.sendReceipt": __relkit_module_59["sendReceipt"], "sales.customerRevenue": __relkit_module_61["customerRevenue"], "sales.placeOrder": __relkit_module_62["placeOrder"], "sales.storeSales": __relkit_module_63["storeSales"], "users.databaseUsers": __relkit_module_65["databaseUsers"] },
  agents: { "orders.order-deep": __relkit_module_32["orderDeep"], "orders.order-review": __relkit_module_33["orderReview"], "orders.order-support": __relkit_module_34["orderSupport"] },
  channels: { "announcements.feed": __relkit_module_19["feed"], "orders.updates": __relkit_module_38["updates"] },
  tools: { "orders.cancel-order": __relkit_module_55["cancelOrder"], "orders.lookup-order": __relkit_module_56["lookupOrder"] },
  routes: { "orders.export": __relkit_module_8["routes"]["POST"], "route.delete.orders.by-order-id": __relkit_module_7["routes"]["DELETE"], "route.get.account.profile": __relkit_module_1["routes"]["GET"], "route.get.announcements": __relkit_module_2["routes"]["GET"], "route.get.database.users": __relkit_module_3["routes"]["GET"], "route.get.docs.optional-catch-all-parts": __relkit_module_4["routes"]["GET"], "route.get.files.catch-all-parts": __relkit_module_5["routes"]["GET"], "route.get.orders": __relkit_module_9["routes"]["GET"], "route.get.orders.by-order-id": __relkit_module_7["routes"]["GET"], "route.get.orders.search": __relkit_module_10["routes"]["GET"], "route.get.reports.by-report-id": __relkit_module_11["routes"]["GET"], "route.get.stores.by-store-id.customers.revenue": __relkit_module_12["routes"]["GET"], "route.get.stores.by-store-id.sales": __relkit_module_14["routes"]["GET"], "route.head.orders.by-order-id": __relkit_module_7["routes"]["HEAD"], "route.options.orders.by-order-id": __relkit_module_7["routes"]["OPTIONS"], "route.patch.orders.by-order-id": __relkit_module_7["routes"]["PATCH"], "route.post.announcements": __relkit_module_2["routes"]["POST"], "route.post.orders": __relkit_module_9["routes"]["POST"], "route.post.stores.by-store-id.orders": __relkit_module_13["routes"]["POST"], "route.post.uploads": __relkit_module_16["routes"]["POST"], "route.put.orders.by-order-id": __relkit_module_7["routes"]["PUT"] },
  constants: {  },
  prompts: {  },
  services: { "account": __relkit_module_18["account"], "announcements": __relkit_module_22["announcements"], "assets": __relkit_module_25["assets"], "auth": __relkit_module_26["auth"], "database": __relkit_module_29["database"], "navigation": __relkit_module_31["navigation"], "orders": __relkit_module_52["orders"], "receipts": __relkit_module_60["receipts"], "sales": __relkit_module_64["sales"], "users": __relkit_module_66["users"] },
  tasks: { "orders.cleanup": __relkit_module_53["cleanup"], "orders.export-orders": __relkit_module_54["exportOrders"] },
  jobs: { "orders.cleanup": __relkit_module_49["cleanup"], "orders.export-orders": __relkit_module_50["exportOrders"] },
  runtimeIntegrationsPlan: runtimeIntegrationsPlanReference,
  middleware: { "order-auth": __relkit_module_6["orderAuth"] },
  hooks: {  },
  requestTransforms: { "orders.normalize-id": __relkit_module_15["normalizeId"].schema },
  application: __relkit_module_0["default"],
  databaseMigrations: { "database": [{ name: "Migration20261206044933_initial", module: __relkit_module_27 }, { name: "Migration20261209120912_stores", module: __relkit_module_28 }] },
  templates: { emails: { "orders.receipt": () => import("..\u002F..\u002Fsrc\u002Ftemplates\u002Femails\u002Forder-receipt.tsx") }, pdfs: { "orders.invoice": () => import("..\u002F..\u002Fsrc\u002Ftemplates\u002Fpdfs\u002Finvoice.tsx") } },
  emails: { "orders.receipt": __relkit_module_39["receipt"] },
  pdfs: { "orders.invoice": __relkit_module_51["invoice"] },
} as const;
