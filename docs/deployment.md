# Deployment

A RelKit application ships as one container image. `relkit docker` writes the `Dockerfile` once,
and the file is yours to edit afterwards. The image runs on any host that keeps a Linux container
running, with Postgres, Redis and S3 from the host or from a provider you choose.

```sh
bun run check
bun run build
bun x relkit docker
docker build -t my-app .
```

RelKit has no deploy command and no deploy targets: the host builds or pulls the image and runs it.
Existing Pulumi stacks keep running under Pulumi itself.

The [Docker deployment page](../apps/docs/content/docs/modules/deployment/docker.mdx) covers the
image, the variables the host must provide, health checks and graceful shutdown.
