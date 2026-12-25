export default defineApp({
  providers: { push: { default: acmePush({ appUrl: "https://shop.example" }) } },
});
