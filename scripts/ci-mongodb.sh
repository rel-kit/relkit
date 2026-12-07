#!/usr/bin/env bash
# Starts the MongoDB servers of the MongoDB suites in CI (design decision 22): `mongo:8.0` as a
# single-node replica set on 27017, the same image standalone on 27018 for the refusal test, and
# `mongodb/mongodb-atlas-local` (a replica set with `mongot`) on 27019 for vector search. A service
# container cannot take the `--replSet` command, so the jobs run this in a step. It returns once the
# replica set has a primary and atlas-local reports healthy.
set -euo pipefail

mongo="mongo:8.0@sha256:9441accde1ef1963cd2c03f8b375d0e68fd0eec1ee087fb5735a4a688023e4f4"
atlas="mongodb/mongodb-atlas-local:8.0@sha256:7320595f400f078dd2535732e4e046b5a32d84fdc66cd483e210e6fc02aeddaa"

docker run -d --name relkit-mongo -p 127.0.0.1:27017:27017 "$mongo" --replSet rs0 --bind_ip_all
docker run -d --name relkit-mongo-standalone -p 127.0.0.1:27018:27017 "$mongo"
docker run -d --name relkit-mongo-search -p 127.0.0.1:27019:27017 "$atlas"

for _ in $(seq 60); do
  docker exec relkit-mongo mongosh --quiet --eval "db.runCommand({ ping: 1 }).ok" && break
  sleep 1
done
docker exec relkit-mongo mongosh --quiet --eval \
  'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] }).ok'
for _ in $(seq 60); do
  test "$(docker exec relkit-mongo mongosh --quiet --eval "rs.status().myState")" = 1 && break
  sleep 1
done
test "$(docker exec relkit-mongo mongosh --quiet --eval "rs.status().myState")" = 1
for _ in $(seq 120); do
  test "$(docker inspect -f '{{.State.Health.Status}}' relkit-mongo-search)" = healthy && break
  sleep 2
done
test "$(docker inspect -f '{{.State.Health.Status}}' relkit-mongo-search)" = healthy
