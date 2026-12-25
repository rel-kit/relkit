export default defineApp({
  providers: {
    push: { default: onesignal({ appUrl: "https://shop.example", groupPrefix: "prod_" }) },
  },
});
