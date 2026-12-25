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
import * as __relkit_module_8 from "../../src/routes/notifications/archive/route.ts";
import * as __relkit_module_9 from "../../src/routes/notifications/devices/[installationId]/route.ts";
import * as __relkit_module_10 from "../../src/routes/notifications/devices/route.ts";
import * as __relkit_module_11 from "../../src/routes/notifications/preferences/route.ts";
import * as __relkit_module_12 from "../../src/routes/notifications/read/route.ts";
import * as __relkit_module_13 from "../../src/routes/notifications/route.ts";
import * as __relkit_module_14 from "../../src/routes/notifications/seen/route.ts";
import * as __relkit_module_15 from "../../src/routes/notifications/summary/route.ts";
import * as __relkit_module_16 from "../../src/routes/orders/[orderId]/route.ts";
import * as __relkit_module_17 from "../../src/routes/orders/checkout/route.ts";
import * as __relkit_module_18 from "../../src/routes/orders/export/route.ts";
import * as __relkit_module_19 from "../../src/routes/orders/route.ts";
import * as __relkit_module_20 from "../../src/routes/orders/search/route.ts";
import * as __relkit_module_21 from "../../src/routes/payments/webhook/route.ts";
import * as __relkit_module_22 from "../../src/routes/reports/[reportId]/route.ts";
import * as __relkit_module_23 from "../../src/routes/stores/[storeId]/customers/revenue/route.ts";
import * as __relkit_module_24 from "../../src/routes/stores/[storeId]/orders/[orderId]/ship/route.ts";
import * as __relkit_module_25 from "../../src/routes/stores/[storeId]/orders/route.ts";
import * as __relkit_module_26 from "../../src/routes/stores/[storeId]/sales/route.ts";
import * as __relkit_module_27 from "../../src/routes/transforms/orders/normalize-id.transform.ts";
import * as __relkit_module_28 from "../../src/routes/uploads/route.ts";
import * as __relkit_module_29 from "../../src/services/account/functions/account-session.function.ts";
import * as __relkit_module_30 from "../../src/services/account/service.ts";
import * as __relkit_module_31 from "../../src/services/announcements/channels/announcements.channel.ts";
import * as __relkit_module_32 from "../../src/services/announcements/functions/get-announcements.function.ts";
import * as __relkit_module_33 from "../../src/services/announcements/functions/post-announcement.function.ts";
import * as __relkit_module_34 from "../../src/services/announcements/service.ts";
import * as __relkit_module_35 from "../../src/services/assets/buckets/assets.bucket.ts";
import * as __relkit_module_36 from "../../src/services/assets/functions/upload-assets.function.ts";
import * as __relkit_module_37 from "../../src/services/assets/service.ts";
import * as __relkit_module_38 from "../../src/services/auth/service.ts";
import * as __relkit_module_39 from "../../src/services/database/migrations/Migration20261206044933_initial.ts";
import * as __relkit_module_40 from "../../src/services/database/migrations/Migration20261209120912_stores.ts";
import * as __relkit_module_41 from "../../src/services/database/migrations/Migration20261217205218_payments.ts";
import * as __relkit_module_42 from "../../src/services/database/migrations/Migration20261225051907_notifications.ts";
import * as __relkit_module_43 from "../../src/services/database/service.ts";
import * as __relkit_module_44 from "../../src/services/navigation/functions/browse-path.function.ts";
import * as __relkit_module_45 from "../../src/services/navigation/service.ts";
import * as __relkit_module_46 from "../../src/services/notifications/service.ts";
import * as __relkit_module_47 from "../../src/services/orders/agents/order-deep.agent.ts";
import * as __relkit_module_48 from "../../src/services/orders/agents/order-review.agent.ts";
import * as __relkit_module_49 from "../../src/services/orders/agents/order-support.agent.ts";
import * as __relkit_module_50 from "../../src/services/orders/buckets/agent-workspace.bucket.ts";
import * as __relkit_module_51 from "../../src/services/orders/cache/checkouts.cache.ts";
import * as __relkit_module_52 from "../../src/services/orders/cache/prices.cache.ts";
import * as __relkit_module_53 from "../../src/services/orders/cache/rate-limits.cache.ts";
import * as __relkit_module_54 from "../../src/services/orders/channels/order-updates.channel.ts";
import * as __relkit_module_55 from "../../src/services/orders/emails/order-receipt.email.ts";
import * as __relkit_module_56 from "../../src/services/orders/errors/order-not-found.error.ts";
import * as __relkit_module_57 from "../../src/services/orders/functions/authorize-order.function.ts";
import * as __relkit_module_58 from "../../src/services/orders/functions/checkout-customer.function.ts";
import * as __relkit_module_59 from "../../src/services/orders/functions/checkout.function.ts";
import * as __relkit_module_60 from "../../src/services/orders/functions/create-order.function.ts";
import * as __relkit_module_61 from "../../src/services/orders/functions/delete-order.function.ts";
import * as __relkit_module_62 from "../../src/services/orders/functions/get-order.function.ts";
import * as __relkit_module_63 from "../../src/services/orders/functions/mark-paid.function.ts";
import * as __relkit_module_64 from "../../src/services/orders/functions/search-orders.function.ts";
import * as __relkit_module_65 from "../../src/services/orders/functions/send-receipt.function.ts";
import * as __relkit_module_66 from "../../src/services/orders/functions/ship-order.function.ts";
import * as __relkit_module_67 from "../../src/services/orders/functions/stream-order-report.function.ts";
import * as __relkit_module_68 from "../../src/services/orders/functions/update-order.function.ts";
import * as __relkit_module_69 from "../../src/services/orders/jobs/cleanup-orders.job.ts";
import * as __relkit_module_70 from "../../src/services/orders/jobs/export-orders.job.ts";
import * as __relkit_module_71 from "../../src/services/orders/notifications/order-shipped.notification.ts";
import * as __relkit_module_72 from "../../src/services/orders/pdfs/invoice.pdf.ts";
import * as __relkit_module_73 from "../../src/services/orders/service.ts";
import * as __relkit_module_74 from "../../src/services/orders/tasks/cleanup-orders.task.ts";
import * as __relkit_module_75 from "../../src/services/orders/tasks/export-orders.task.ts";
import * as __relkit_module_76 from "../../src/services/orders/tools/cancel-order.tool.ts";
import * as __relkit_module_77 from "../../src/services/orders/tools/lookup-order.tool.ts";
import * as __relkit_module_78 from "../../src/services/payments/service.ts";
import * as __relkit_module_79 from "../../src/services/receipts/buckets/receipts.bucket.ts";
import * as __relkit_module_80 from "../../src/services/receipts/errors/receipt-storage-unavailable.error.ts";
import * as __relkit_module_81 from "../../src/services/receipts/functions/send-receipt.function.ts";
import * as __relkit_module_82 from "../../src/services/receipts/service.ts";
import * as __relkit_module_83 from "../../src/services/sales/functions/customer-revenue.function.ts";
import * as __relkit_module_84 from "../../src/services/sales/functions/place-order.function.ts";
import * as __relkit_module_85 from "../../src/services/sales/functions/store-sales.function.ts";
import * as __relkit_module_86 from "../../src/services/sales/service.ts";
import * as __relkit_module_87 from "../../src/services/users/functions/database-users.function.ts";
import * as __relkit_module_88 from "../../src/services/users/service.ts";

__relkit_bindImportSiblings({ imports: [{ descriptor: __relkit_module_46["notifications"], service: "notifications" }, { descriptor: __relkit_module_78["payments"], service: "payments" }] });
__relkit_bindDescriptorIdentity(__relkit_module_0["default"], "commerce-api");
__relkit_bindDescriptorIdentity(__relkit_module_1["routes"]["GET"], "route.get.account.profile");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["GET"], "route.get.announcements");
__relkit_bindDescriptorIdentity(__relkit_module_2["routes"]["POST"], "route.post.announcements");
__relkit_bindDescriptorIdentity(__relkit_module_3["routes"]["GET"], "route.get.database.users");
__relkit_bindDescriptorIdentity(__relkit_module_4["routes"]["GET"], "route.get.docs.optional-catch-all-parts");
__relkit_bindDescriptorIdentity(__relkit_module_5["routes"]["GET"], "route.get.files.catch-all-parts");
__relkit_bindDescriptorIdentity(__relkit_module_6["orderAuth"], "order-auth");
__relkit_bindDescriptorIdentity(__relkit_module_7["paymentsVerifySignature"], "payments-verify-signature");
__relkit_bindDescriptorIdentity(__relkit_module_8["routes"]["POST"], "route.post.notifications.archive");
__relkit_bindDescriptorIdentity(__relkit_module_9["routes"]["DELETE"], "route.delete.notifications.devices.by-installation-id");
__relkit_bindDescriptorIdentity(__relkit_module_10["routes"]["POST"], "route.post.notifications.devices");
__relkit_bindDescriptorIdentity(__relkit_module_11["routes"]["GET"], "route.get.notifications.preferences");
__relkit_bindDescriptorIdentity(__relkit_module_11["routes"]["PUT"], "route.put.notifications.preferences");
__relkit_bindDescriptorIdentity(__relkit_module_12["routes"]["POST"], "route.post.notifications.read");
__relkit_bindDescriptorIdentity(__relkit_module_13["routes"]["GET"], "route.get.notifications");
__relkit_bindDescriptorIdentity(__relkit_module_14["routes"]["POST"], "route.post.notifications.seen");
__relkit_bindDescriptorIdentity(__relkit_module_15["routes"]["GET"], "route.get.notifications.summary");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["DELETE"], "route.delete.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["GET"], "route.get.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["HEAD"], "route.head.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["OPTIONS"], "route.options.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["PATCH"], "route.patch.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_16["routes"]["PUT"], "route.put.orders.by-order-id");
__relkit_bindDescriptorIdentity(__relkit_module_17["routes"]["POST"], "route.post.orders.checkout");
__relkit_bindDescriptorIdentity(__relkit_module_18["routes"]["POST"], "orders.export");
__relkit_bindDescriptorIdentity(__relkit_module_19["routes"]["GET"], "route.get.orders");
__relkit_bindDescriptorIdentity(__relkit_module_19["routes"]["POST"], "route.post.orders");
__relkit_bindDescriptorIdentity(__relkit_module_20["routes"]["GET"], "route.get.orders.search");
__relkit_bindDescriptorIdentity(__relkit_module_21["routes"]["POST"], "route.post.payments.webhook");
__relkit_bindDescriptorIdentity(__relkit_module_22["routes"]["GET"], "route.get.reports.by-report-id");
__relkit_bindDescriptorIdentity(__relkit_module_23["routes"]["GET"], "route.get.stores.by-store-id.customers.revenue");
__relkit_bindDescriptorIdentity(__relkit_module_24["routes"]["POST"], "route.post.stores.by-store-id.orders.by-order-id.ship");
__relkit_bindDescriptorIdentity(__relkit_module_25["routes"]["POST"], "route.post.stores.by-store-id.orders");
__relkit_bindDescriptorIdentity(__relkit_module_26["routes"]["GET"], "route.get.stores.by-store-id.sales");
__relkit_bindDescriptorIdentity(__relkit_module_27["normalizeId"], "orders.normalize-id");
__relkit_bindDescriptorIdentity(__relkit_module_28["routes"]["POST"], "route.post.uploads");
__relkit_bindDescriptorIdentity(__relkit_module_29["accountSession"], "account.accountSession");
__relkit_bindDescriptorIdentity(__relkit_module_30["account"], "account");
__relkit_bindDescriptorIdentity(__relkit_module_31["feed"], "announcements.feed");
__relkit_bindDescriptorIdentity(__relkit_module_32["getAnnouncements"], "announcements.getAnnouncements");
__relkit_bindDescriptorIdentity(__relkit_module_33["postAnnouncement"], "announcements.postAnnouncement");
__relkit_bindDescriptorIdentity(__relkit_module_34["announcements"], "announcements");
__relkit_bindDescriptorIdentity(__relkit_module_35["objects"], "assets.objects");
__relkit_bindDescriptorIdentity(__relkit_module_36["uploadAssets"], "assets.uploadAssets");
__relkit_bindDescriptorIdentity(__relkit_module_37["assets"], "assets");
__relkit_bindDescriptorIdentity(__relkit_module_38["auth"], "auth");
__relkit_bindDescriptorIdentity(__relkit_module_43["database"], "database");
__relkit_bindDescriptorIdentity(__relkit_module_44["browsePath"], "navigation.browsePath");
__relkit_bindDescriptorIdentity(__relkit_module_45["navigation"], "navigation");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"], "notifications");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["channel:inbox"], "notifications.inbox");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["error:deviceNotAccepted"], "notifications.deviceNotAccepted");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["error:groupNotAccepted"], "notifications.groupNotAccepted");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["error:preferenceRequired"], "notifications.preferenceRequired");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["error:preferenceUnknown"], "notifications.preferenceUnknown");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["error:pushEntryUnclear"], "notifications.pushEntryUnclear");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:accept"], "notifications.accept");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:addToGroup"], "notifications.addToGroup");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:archive"], "notifications.archive");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:cancel"], "notifications.cancel");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:getPreferences"], "notifications.getPreferences");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:getPushIdentity"], "notifications.getPushIdentity");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:getSummary"], "notifications.getSummary");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:listInbox"], "notifications.listInbox");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:markRead"], "notifications.markRead");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:markSeen"], "notifications.markSeen");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:registerDevice"], "notifications.registerDevice");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:removeFromGroup"], "notifications.removeFromGroup");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:removeUser"], "notifications.removeUser");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:setPreference"], "notifications.setPreference");
__relkit_bindDescriptorIdentity(__relkit_module_46["notifications"]["function:unregisterDevice"], "notifications.unregisterDevice");
__relkit_bindDescriptorIdentity(__relkit_module_47["orderDeep"], "orders.order-deep");
__relkit_bindDescriptorIdentity(__relkit_module_47["orderDeep"]["backend"], "orders.agent-workspace");
__relkit_bindDescriptorIdentity(__relkit_module_47["orderDeep"]["subagents"][0], "inventory-specialist");
__relkit_bindDescriptorIdentity(__relkit_module_48["orderReview"], "orders.order-review");
__relkit_bindDescriptorIdentity(__relkit_module_49["orderSupport"], "orders.order-support");
__relkit_bindDescriptorIdentity(__relkit_module_50["agentWorkspace"], "orders.agent-workspace");
__relkit_bindDescriptorIdentity(__relkit_module_51["checkouts"], "orders.checkouts");
__relkit_bindDescriptorIdentity(__relkit_module_52["prices"], "orders.prices");
__relkit_bindDescriptorIdentity(__relkit_module_53["rateLimits"], "orders.rate-limits");
__relkit_bindDescriptorIdentity(__relkit_module_54["updates"], "orders.updates");
__relkit_bindDescriptorIdentity(__relkit_module_55["receipt"], "orders.receipt");
__relkit_bindDescriptorIdentity(__relkit_module_56["notFound"], "orders.not-found");
__relkit_bindDescriptorIdentity(__relkit_module_57["authorizeOrder"], "orders.authorizeOrder");
__relkit_bindDescriptorIdentity(__relkit_module_58["checkoutCustomer"], "orders.checkoutCustomer");
__relkit_bindDescriptorIdentity(__relkit_module_59["checkout"], "orders.checkout");
__relkit_bindDescriptorIdentity(__relkit_module_60["createOrder"], "orders.createOrder");
__relkit_bindDescriptorIdentity(__relkit_module_61["deleteOrder"], "orders.deleteOrder");
__relkit_bindDescriptorIdentity(__relkit_module_62["getOrder"], "orders.getOrder");
__relkit_bindDescriptorIdentity(__relkit_module_63["markPaid"], "orders.markPaid");
__relkit_bindDescriptorIdentity(__relkit_module_64["searchOrders"], "orders.searchOrders");
__relkit_bindDescriptorIdentity(__relkit_module_65["sendReceipt"], "orders.sendReceipt");
__relkit_bindDescriptorIdentity(__relkit_module_65["sendReceipt"]["errors"][0], "emails.send-failed");
__relkit_bindDescriptorIdentity(__relkit_module_66["shipOrder"], "orders.shipOrder");
__relkit_bindDescriptorIdentity(__relkit_module_67["streamOrderReport"], "orders.streamOrderReport");
__relkit_bindDescriptorIdentity(__relkit_module_68["updateOrder"], "orders.updateOrder");
__relkit_bindDescriptorIdentity(__relkit_module_69["cleanup"], "orders.cleanup");
__relkit_bindDescriptorIdentity(__relkit_module_70["exportOrders"], "orders.export-orders");
__relkit_bindDescriptorIdentity(__relkit_module_71["orderShipped"], "orders.orderShipped");
__relkit_bindDescriptorIdentity(__relkit_module_72["invoice"], "orders.invoice");
__relkit_bindDescriptorIdentity(__relkit_module_73["orders"], "orders");
__relkit_bindDescriptorIdentity(__relkit_module_74["cleanup"], "orders.cleanup");
__relkit_bindDescriptorIdentity(__relkit_module_75["exportOrders"], "orders.export-orders");
__relkit_bindDescriptorIdentity(__relkit_module_76["cancelOrder"], "orders.cancel-order");
__relkit_bindDescriptorIdentity(__relkit_module_77["lookupOrder"], "orders.lookup-order");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"], "payments");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["bucket:receipts"], "payments.receipts");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["cache:idempotency"], "payments.idempotency");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["error:declined"], "payments.declined");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["event:failed"], "payments.failed");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["event:paid"], "payments.paid");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["function:createPayment"], "payments.createPayment");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["function:getPayment"], "payments.getPayment");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["function:handleWebhook"], "payments.handleWebhook");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["function:refund"], "payments.refund");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["hook:getCustomer"], "payments.getCustomer");
__relkit_bindDescriptorIdentity(__relkit_module_78["payments"]["middleware:verifySignature"], "payments.verifySignature");
__relkit_bindDescriptorIdentity(__relkit_module_79["objects"], "receipts.objects");
__relkit_bindDescriptorIdentity(__relkit_module_80["storageUnavailable"], "receipts.storage-unavailable");
__relkit_bindDescriptorIdentity(__relkit_module_81["sendReceipt"], "receipts.sendReceipt");
__relkit_bindDescriptorIdentity(__relkit_module_82["receipts"], "receipts");
__relkit_bindDescriptorIdentity(__relkit_module_83["customerRevenue"], "sales.customerRevenue");
__relkit_bindDescriptorIdentity(__relkit_module_84["placeOrder"], "sales.placeOrder");
__relkit_bindDescriptorIdentity(__relkit_module_85["storeSales"], "sales.storeSales");
__relkit_bindDescriptorIdentity(__relkit_module_86["sales"], "sales");
__relkit_bindDescriptorIdentity(__relkit_module_87["databaseUsers"], "users.databaseUsers");
__relkit_bindDescriptorIdentity(__relkit_module_88["users"], "users");

export const manifestContractVersion = 11 as const;
export const manifestGeneratorVersion = 7 as const;
export const manifestGraphHash = "sha256:fa4d1ebd9d3e6b6d04fc6b7e6a9d193375ed1b688e16180f9dbce7b6ff305160" as const;
export const runtimeIntegrationsPlanReference = { version: 1, fileName: "runtime-integrations.plan.json", graphHash: manifestGraphHash } as const;
export const runtimeManifest = {
  contractVersion: manifestContractVersion,
  generatorVersion: manifestGeneratorVersion,
  graphHash: manifestGraphHash,
  activationFingerprint: runtimeActivationFingerprint,
  functions: { "account.accountSession": __relkit_module_29["accountSession"].handler, "announcements.getAnnouncements": __relkit_module_32["getAnnouncements"].handler, "announcements.postAnnouncement": __relkit_module_33["postAnnouncement"].handler, "assets.uploadAssets": __relkit_module_36["uploadAssets"].handler, "navigation.browsePath": __relkit_module_44["browsePath"].handler, "notifications.accept": __relkit_module_46["notifications"]["function:accept"].handler, "notifications.addToGroup": __relkit_module_46["notifications"]["function:addToGroup"].handler, "notifications.archive": __relkit_module_46["notifications"]["function:archive"].handler, "notifications.cancel": __relkit_module_46["notifications"]["function:cancel"].handler, "notifications.getPreferences": __relkit_module_46["notifications"]["function:getPreferences"].handler, "notifications.getPushIdentity": __relkit_module_46["notifications"]["function:getPushIdentity"].handler, "notifications.getSummary": __relkit_module_46["notifications"]["function:getSummary"].handler, "notifications.listInbox": __relkit_module_46["notifications"]["function:listInbox"].handler, "notifications.markRead": __relkit_module_46["notifications"]["function:markRead"].handler, "notifications.markSeen": __relkit_module_46["notifications"]["function:markSeen"].handler, "notifications.registerDevice": __relkit_module_46["notifications"]["function:registerDevice"].handler, "notifications.removeFromGroup": __relkit_module_46["notifications"]["function:removeFromGroup"].handler, "notifications.removeUser": __relkit_module_46["notifications"]["function:removeUser"].handler, "notifications.setPreference": __relkit_module_46["notifications"]["function:setPreference"].handler, "notifications.unregisterDevice": __relkit_module_46["notifications"]["function:unregisterDevice"].handler, "orders.authorizeOrder": __relkit_module_57["authorizeOrder"].handler, "orders.checkout": __relkit_module_59["checkout"].handler, "orders.checkoutCustomer": __relkit_module_58["checkoutCustomer"].handler, "orders.createOrder": __relkit_module_60["createOrder"].handler, "orders.deleteOrder": __relkit_module_61["deleteOrder"].handler, "orders.getOrder": __relkit_module_62["getOrder"].handler, "orders.markPaid": __relkit_module_63["markPaid"].handler, "orders.searchOrders": __relkit_module_64["searchOrders"].handler, "orders.sendReceipt": __relkit_module_65["sendReceipt"].handler, "orders.shipOrder": __relkit_module_66["shipOrder"].handler, "orders.streamOrderReport": __relkit_module_67["streamOrderReport"].handler, "orders.updateOrder": __relkit_module_68["updateOrder"].handler, "payments.createPayment": __relkit_module_78["payments"]["function:createPayment"].handler, "payments.getCustomer": __relkit_module_78["payments"]["hook:getCustomer"].handler, "payments.getPayment": __relkit_module_78["payments"]["function:getPayment"].handler, "payments.handleWebhook": __relkit_module_78["payments"]["function:handleWebhook"].handler, "payments.refund": __relkit_module_78["payments"]["function:refund"].handler, "receipts.sendReceipt": __relkit_module_81["sendReceipt"].handler, "relkit.agent.orders.order-deep.invoke": __relkit_createGeneratedAgentFunction("orders.order-deep"), "relkit.agent.orders.order-review.invoke": __relkit_createGeneratedAgentFunction("orders.order-review"), "relkit.agent.orders.order-support.invoke": __relkit_createGeneratedAgentFunction("orders.order-support"), "sales.customerRevenue": __relkit_module_83["customerRevenue"].handler, "sales.placeOrder": __relkit_module_84["placeOrder"].handler, "sales.storeSales": __relkit_module_85["storeSales"].handler, "users.databaseUsers": __relkit_module_87["databaseUsers"].handler },
  targets: { "account.accountSession": __relkit_module_29["accountSession"], "announcements.getAnnouncements": __relkit_module_32["getAnnouncements"], "announcements.postAnnouncement": __relkit_module_33["postAnnouncement"], "assets.uploadAssets": __relkit_module_36["uploadAssets"], "navigation.browsePath": __relkit_module_44["browsePath"], "notifications.accept": __relkit_module_46["notifications"]["function:accept"], "notifications.addToGroup": __relkit_module_46["notifications"]["function:addToGroup"], "notifications.archive": __relkit_module_46["notifications"]["function:archive"], "notifications.cancel": __relkit_module_46["notifications"]["function:cancel"], "notifications.getPreferences": __relkit_module_46["notifications"]["function:getPreferences"], "notifications.getPushIdentity": __relkit_module_46["notifications"]["function:getPushIdentity"], "notifications.getSummary": __relkit_module_46["notifications"]["function:getSummary"], "notifications.listInbox": __relkit_module_46["notifications"]["function:listInbox"], "notifications.markRead": __relkit_module_46["notifications"]["function:markRead"], "notifications.markSeen": __relkit_module_46["notifications"]["function:markSeen"], "notifications.registerDevice": __relkit_module_46["notifications"]["function:registerDevice"], "notifications.removeFromGroup": __relkit_module_46["notifications"]["function:removeFromGroup"], "notifications.removeUser": __relkit_module_46["notifications"]["function:removeUser"], "notifications.setPreference": __relkit_module_46["notifications"]["function:setPreference"], "notifications.unregisterDevice": __relkit_module_46["notifications"]["function:unregisterDevice"], "orders.authorizeOrder": __relkit_module_57["authorizeOrder"], "orders.checkout": __relkit_module_59["checkout"], "orders.checkoutCustomer": __relkit_module_58["checkoutCustomer"], "orders.createOrder": __relkit_module_60["createOrder"], "orders.deleteOrder": __relkit_module_61["deleteOrder"], "orders.getOrder": __relkit_module_62["getOrder"], "orders.markPaid": __relkit_bindFunctionEvents(__relkit_module_63["markPaid"], __relkit_module_78["payments"]["event:paid"]), "orders.searchOrders": __relkit_module_64["searchOrders"], "orders.sendReceipt": __relkit_module_65["sendReceipt"], "orders.shipOrder": __relkit_module_66["shipOrder"], "orders.streamOrderReport": __relkit_module_67["streamOrderReport"], "orders.updateOrder": __relkit_module_68["updateOrder"], "payments.createPayment": __relkit_module_78["payments"]["function:createPayment"], "payments.getCustomer": __relkit_module_78["payments"]["hook:getCustomer"], "payments.getPayment": __relkit_module_78["payments"]["function:getPayment"], "payments.handleWebhook": __relkit_module_78["payments"]["function:handleWebhook"], "payments.refund": __relkit_module_78["payments"]["function:refund"], "receipts.sendReceipt": __relkit_module_81["sendReceipt"], "sales.customerRevenue": __relkit_module_83["customerRevenue"], "sales.placeOrder": __relkit_module_84["placeOrder"], "sales.storeSales": __relkit_module_85["storeSales"], "users.databaseUsers": __relkit_module_87["databaseUsers"] },
  agents: { "orders.order-deep": __relkit_module_47["orderDeep"], "orders.order-review": __relkit_module_48["orderReview"], "orders.order-support": __relkit_module_49["orderSupport"] },
  channels: { "announcements.feed": __relkit_module_31["feed"], "notifications.inbox": __relkit_module_46["notifications"]["channel:inbox"], "orders.updates": __relkit_module_54["updates"] },
  tools: { "orders.cancel-order": __relkit_module_76["cancelOrder"], "orders.lookup-order": __relkit_module_77["lookupOrder"] },
  routes: { "orders.export": __relkit_module_18["routes"]["POST"], "route.delete.notifications.devices.by-installation-id": __relkit_module_9["routes"]["DELETE"], "route.delete.orders.by-order-id": __relkit_module_16["routes"]["DELETE"], "route.get.account.profile": __relkit_module_1["routes"]["GET"], "route.get.announcements": __relkit_module_2["routes"]["GET"], "route.get.database.users": __relkit_module_3["routes"]["GET"], "route.get.docs.optional-catch-all-parts": __relkit_module_4["routes"]["GET"], "route.get.files.catch-all-parts": __relkit_module_5["routes"]["GET"], "route.get.notifications": __relkit_module_13["routes"]["GET"], "route.get.notifications.preferences": __relkit_module_11["routes"]["GET"], "route.get.notifications.summary": __relkit_module_15["routes"]["GET"], "route.get.orders": __relkit_module_19["routes"]["GET"], "route.get.orders.by-order-id": __relkit_module_16["routes"]["GET"], "route.get.orders.search": __relkit_module_20["routes"]["GET"], "route.get.reports.by-report-id": __relkit_module_22["routes"]["GET"], "route.get.stores.by-store-id.customers.revenue": __relkit_module_23["routes"]["GET"], "route.get.stores.by-store-id.sales": __relkit_module_26["routes"]["GET"], "route.head.orders.by-order-id": __relkit_module_16["routes"]["HEAD"], "route.options.orders.by-order-id": __relkit_module_16["routes"]["OPTIONS"], "route.patch.orders.by-order-id": __relkit_module_16["routes"]["PATCH"], "route.post.announcements": __relkit_module_2["routes"]["POST"], "route.post.notifications.archive": __relkit_module_8["routes"]["POST"], "route.post.notifications.devices": __relkit_module_10["routes"]["POST"], "route.post.notifications.read": __relkit_module_12["routes"]["POST"], "route.post.notifications.seen": __relkit_module_14["routes"]["POST"], "route.post.orders": __relkit_module_19["routes"]["POST"], "route.post.orders.checkout": __relkit_module_17["routes"]["POST"], "route.post.payments.webhook": __relkit_module_21["routes"]["POST"], "route.post.stores.by-store-id.orders": __relkit_module_25["routes"]["POST"], "route.post.stores.by-store-id.orders.by-order-id.ship": __relkit_module_24["routes"]["POST"], "route.post.uploads": __relkit_module_28["routes"]["POST"], "route.put.notifications.preferences": __relkit_module_11["routes"]["PUT"], "route.put.orders.by-order-id": __relkit_module_16["routes"]["PUT"] },
  constants: {  },
  prompts: {  },
  services: { "account": __relkit_module_30["account"], "announcements": __relkit_module_34["announcements"], "assets": __relkit_module_37["assets"], "auth": __relkit_module_38["auth"], "database": __relkit_module_43["database"], "navigation": __relkit_module_45["navigation"], "notifications": __relkit_module_46["notifications"], "orders": __relkit_module_73["orders"], "payments": __relkit_module_78["payments"], "receipts": __relkit_module_82["receipts"], "sales": __relkit_module_86["sales"], "users": __relkit_module_88["users"] },
  tasks: { "orders.cleanup": __relkit_module_74["cleanup"], "orders.export-orders": __relkit_module_75["exportOrders"] },
  jobs: { "orders.cleanup": __relkit_module_69["cleanup"], "orders.export-orders": __relkit_module_70["exportOrders"] },
  runtimeIntegrationsPlan: runtimeIntegrationsPlanReference,
  middleware: { "order-auth": __relkit_module_6["orderAuth"], "payments-verify-signature": __relkit_module_7["paymentsVerifySignature"], "payments.verifySignature": __relkit_module_78["payments"]["middleware:verifySignature"] },
  hooks: {  },
  requestTransforms: { "orders.normalize-id": __relkit_module_27["normalizeId"].schema },
  application: __relkit_module_0["default"],
  databaseMigrations: { "database": [{ name: "Migration20261206044933_initial", module: __relkit_module_39 }, { name: "Migration20261209120912_stores", module: __relkit_module_40 }, { name: "Migration20261217205218_payments", module: __relkit_module_41 }, { name: "Migration20261225051907_notifications", module: __relkit_module_42 }] },
  templates: { emails: { "orders.receipt": () => import("..\u002F..\u002Fsrc\u002Ftemplates\u002Femails\u002Forder-receipt.tsx") }, pdfs: { "orders.invoice": () => import("..\u002F..\u002Fsrc\u002Ftemplates\u002Fpdfs\u002Finvoice.tsx") } },
  emails: { "orders.receipt": __relkit_module_55["receipt"] },
  pdfs: { "orders.invoice": __relkit_module_72["invoice"] },
  events: { "payments.failed": __relkit_module_78["payments"]["event:failed"], "payments.paid": __relkit_module_78["payments"]["event:paid"] },
} as const;
