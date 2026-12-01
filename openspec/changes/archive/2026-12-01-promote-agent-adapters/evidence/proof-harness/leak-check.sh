# Two visitors use the same public thread ID on the same agent; each must get its own native thread.
# Run from the directory that holds the state files: bash leak-check.sh <port> "$PWD"
port=$1; P=$2; T=shared-$RANDOM
spec="[{\"agentId\":\"hello.proof-assistant\",\"threadId\":\"$T\",\"payload\":{\"message\":\"go\"},\"resume\":{\"decisions\":[{\"type\":\"approve\"}]},\"expectText\":\"finished\"}]"
VISITOR=alice bun proof-harness.ts start http://127.0.0.1:$port $P/a.json "$spec" | grep waiting
VISITOR=bob bun proof-harness.ts start http://127.0.0.1:$port $P/b.json "$spec" | grep waiting
echo "checkpoint rows under the public ID: $(docker exec relkit-proof-pg psql -U proof -d proof -At -c "select count(*) from checkpoints where thread_id='$T';")"
echo "native threads written in the last minute: $(docker exec relkit-proof-pg psql -U proof -d proof -At -c "select count(distinct thread_id) from checkpoints where thread_id like 'relkit-thread:%' and checkpoint->>'ts' > to_char(now() at time zone 'utc' - interval '1 minute', 'YYYY-MM-DD\"T\"HH24:MI');")"
VISITOR=alice bun proof-harness.ts resume http://127.0.0.1:$port $P/a.json "$spec" | grep resumed
VISITOR=bob bun proof-harness.ts resume http://127.0.0.1:$port $P/b.json "$spec" | grep resumed
