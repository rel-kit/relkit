# The reference container of the development-loop benchmark (development-loop specification,
# "Benchmarks run in a reference container"). `bun scripts/benchmark-dev-loop.ts --container`
# builds this image on the reference machine and on the CI runner, copies the checkout onto a
# named volume, and runs the benchmark with the limits in `container-limits.ts`. The base image
# is pinned by the digest of its multi-platform index, so linux/amd64 and linux/arm64 resolve
# to the same release of Node 24.11.1 on Debian bookworm.
FROM node:24.11.1-bookworm@sha256:9a2ed90cd91b1f3412affe080b62e69b057ba8661d9844e143a6bbd76a23260f

# git for the commit record, procps for the memory sampler's `ps`, util-linux for `mountpoint`.
RUN apt-get update \
  && apt-get install -y --no-install-recommends git procps util-linux \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g bun@1.3.10 \
  && bun --version

# Bun's runtime transpiler cache and Node's compile cache live on the benchmark's volume, not in
# the container, so they survive from one container to the next as they survive on a developer's
# machine. Without them the first `relkit check` in each container transpiles the CLI again and
# peaks about 140 MiB higher (meet-1-0-criteria evidence/report.md, 2.4).
ENV NO_COLOR=1 \
  TURBO_TELEMETRY_DISABLED=1 \
  NEXT_TELEMETRY_DISABLED=1 \
  RELKIT_DEV_LOOP_CONTAINER=1 \
  BUN_RUNTIME_TRANSPILER_CACHE_PATH=/bench/relkit/test-results/dev-loop-benchmark/cache/bun \
  NODE_COMPILE_CACHE=/bench/relkit/test-results/dev-loop-benchmark/cache/node

WORKDIR /bench/relkit
