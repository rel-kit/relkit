channels: {
  push: {
    provider: ({ orderId }) => ({
      ios_badgeType: "Increase",
      ios_badgeCount: 1,
      thread_id: orderId,
      web_buttons: [{ id: "track", text: "Track", url: `https://shop.example/track/${orderId}` }],
    }),
  },
},
