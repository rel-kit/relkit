#!/usr/bin/env bash
# run.sh <project> <bun|node> <port> <label> <specJson> [extra env file]
set -u
project=$1 runtime=$2 port=$3 label=$4 spec=$5 envfile=${6:-}
cd "$project"
log="$project/.proof-$label.log"
: > "$log"
start_server() {
  (
    [ -n "$envfile" ] && set -a && . "$envfile" && set +a
    export RELKIT_INNGEST_SERVE_ORIGIN="http://host.docker.internal:$port" PORT=$port NODE_ENV=production RELKIT_ENV=production RELKIT_ALLOWED_ORIGINS="http://127.0.0.1:$port"
    exec $runtime .relkit/build/server/index.js
  ) >> "$log" 2>&1 &
  pid=$!
  for _ in $(seq 1 150); do
    curl -sf "http://127.0.0.1:$port/_relkit/v1/client/identity" >/dev/null && return 0
    kill -0 $pid 2>/dev/null || { echo "server exited"; tail -30 "$log"; return 1; }
    sleep 0.2
  done
  echo "server did not start"; tail -30 "$log"; return 1
}
stop_server() { kill -TERM $pid 2>/dev/null; wait $pid 2>/dev/null; }
echo "== $label ($runtime $($runtime --version))"
bun ./node_modules/.bin/relkit build --runtime $runtime 2>&1 | tail -3
start_server || exit 1
echo "server pid $pid started"
bun proof-harness.ts start "http://127.0.0.1:$port" "$project/.proof-$label.json" "$spec" || { stop_server; tail -40 "$log"; exit 1; }
stop_server
echo "server stopped (restart)"
start_server || exit 1
echo "server pid $pid started again"
bun proof-harness.ts resume "http://127.0.0.1:$port" "$project/.proof-$label.json" "$spec" || { stop_server; tail -40 "$log"; exit 1; }
stop_server
/usr/bin/grep -h "RELKIT_DEPENDENCY_VERSION" "$log" | sort -u | head -5
echo "== $label passed"
