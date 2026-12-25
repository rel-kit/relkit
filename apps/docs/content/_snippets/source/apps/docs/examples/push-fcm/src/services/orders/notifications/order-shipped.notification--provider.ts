channels: {
  push: {
    collapseKey: ({ orderId }) => `order-${orderId}`,
    provider: {
      android: { notification: { channel_id: "orders", sound: "default" } },
      apns: { payload: { aps: { sound: "default", badge: 1 } } },
      webpush: { notification: { icon: "/icons/order.png" } },
    },
  },
},
