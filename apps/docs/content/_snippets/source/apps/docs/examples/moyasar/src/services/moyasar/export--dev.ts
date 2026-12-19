dev: {
  props: { sandbox: true },
  hooks: { getCustomer: async ({ orderId }) => ({ email: `${orderId}@example.com` }) },
},
