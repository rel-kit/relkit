s=$1
cat <<J
[{"agentId":"orders.order-support","threadId":"support:$s","payload":{"message":"Where is order demo-1?"},"resume":{"decisions":[{"type":"approve"}]},"expectText":"Order demo-1 is ready."},
 {"agentId":"orders.order-review","threadId":"review:$s","payload":{"orderId":"demo-1"},"resume":true,"expectText":"approved"},
 {"agentId":"orders.order-deep","threadId":"deep:$s","payload":{"message":"Delegate an inventory check."},"resume":{"decisions":[{"type":"approve"}]},"expectText":"inventory specialist confirmed"}]
J
