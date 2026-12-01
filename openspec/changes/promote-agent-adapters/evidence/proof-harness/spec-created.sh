# prints the spec JSON for the created project with a label-unique thread suffix
s=$1
cat <<J
[{"agentId":"hello.proof-assistant","threadId":"assistant:$s","payload":{"message":"go"},"resume":{"decisions":[{"type":"approve"}]},"expectText":"finished"},
 {"agentId":"hello.proof-review","threadId":"review:$s","payload":{"request":"Publish"},"resume":true,"expectText":"Publish approved"},
 {"agentId":"hello.proof-deep","threadId":"deep:$s","payload":{"message":"go"},"resume":{"decisions":[{"type":"approve"}]},"expectText":"finished"}]
J
