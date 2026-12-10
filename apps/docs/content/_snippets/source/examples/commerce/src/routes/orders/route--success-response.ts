POST: {
  member: "createOrder",
  successStatus: 201,
  response: (order) => ({ headers: { location: `/orders/${order.orderId}` } }),
},
