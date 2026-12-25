export default defineApp({
  providers: {
    push: { default: fcm({ appUrl: "https://shop.example", groupPrefix: "prod_" }) },
  },
});
