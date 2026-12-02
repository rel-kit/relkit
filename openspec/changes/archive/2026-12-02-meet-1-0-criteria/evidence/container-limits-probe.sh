#!/usr/bin/env bash
# Tests which CPU, memory and disk limits Docker enforces on this host (task 1.3).
# Each limit is read back from the container's control group and then exercised:
# CPU by busy loops measured against cpu.stat, memory by allocating past the limit,
# disk by direct and fsync'd writes and direct reads on a named volume with rate limits,
# and an in-memory volume as the fallback the design names. Prints one block per test.
# Usage: container-limits-probe.sh [cpus] [cpuset] [memory] [rate-mb]
set -uo pipefail

cpus="${1:-4}"
cpuset="${2:-0-3}"
memory="${3:-8g}"
rate="${4:-100}"
image="ubuntu:24.04"
volume="relkit-limits-probe-$$"

docker pull -q "$image" > /dev/null

echo "== host"
uname -srm
docker info --format 'docker {{.ServerVersion}}, {{.OperatingSystem}}, kernel {{.KernelVersion}}, cgroup v{{.CgroupVersion}}, driver {{.CgroupDriver}}, {{.NCPU}} CPUs, {{.MemTotal}} bytes'
cat /proc/loadavg 2> /dev/null || uptime

# The block device that holds Docker's data, seen from the daemon's side (the VM on Docker Desktop).
device="$(docker run --rm --privileged --pid=host "$image" nsenter -t 1 -m -- sh -c '
  root=$(docker info -f "{{.DockerRootDir}}" 2> /dev/null || echo /var/lib/docker)
  [ -d "$root" ] || root=/var/lib/docker
  [ -d "$root" ] || root=/
  majmin=$(mountpoint -d "$(df -P "$root" | awk "NR==2{print \$6}")")
  parent=$(basename "$(readlink -f /sys/dev/block/$majmin/..)")
  if [ -e "/sys/block/$parent" ]; then echo "/dev/$parent"; else echo "/dev/$(basename "$(readlink -f /sys/dev/block/$majmin)")"; fi
' 2> /dev/null)"
echo "docker data device: ${device:-unknown}"

limits=(--cpus "$cpus" --cpuset-cpus "$cpuset" --memory "$memory" --memory-swap "$memory")
io=(--device-read-bps "$device:${rate}mb" --device-write-bps "$device:${rate}mb")

echo
echo "== control group of a container with --cpus $cpus --cpuset-cpus $cpuset --memory $memory --memory-swap $memory, ${rate} MB/s on $device"
docker volume create "$volume" > /dev/null
docker run --rm "${limits[@]}" "${io[@]}" -v "$volume:/work" "$image" sh -c '
  cd /sys/fs/cgroup
  for f in cpu.max cpuset.cpus.effective memory.max memory.swap.max memory.high io.max; do
    printf "%-24s %s\n" "$f" "$(cat $f 2> /dev/null | tr "\n" " " || echo absent)"
  done
  printf "%-24s %s\n" nproc "$(nproc)"
  printf "%-24s %s\n" MemTotal "$(awk "/MemTotal/{print \$2\" kB\"}" /proc/meminfo)"
'

echo
echo "== CPU: 8 busy loops for 5 s; effective CPUs = usage / wall"
docker run --rm "${limits[@]}" "$image" sh -c '
  before=$(awk "/usage_usec/{print \$2}" /sys/fs/cgroup/cpu.stat); start=$(date +%s%N)
  for i in 1 2 3 4 5 6 7 8; do timeout 5 sh -c "while :; do :; done" & done; wait
  after=$(awk "/usage_usec/{print \$2}" /sys/fs/cgroup/cpu.stat); end=$(date +%s%N)
  awk -v u=$((after-before)) -v w=$(((end-start)/1000)) "BEGIN{printf \"effective CPUs %.2f\n\", u/w}"
'

echo
echo "== memory: allocate 1.5 times the limit in a container limited to 512 MiB"
docker run --rm --memory 512m --memory-swap 512m "$image" sh -c 'head -c 805306368 /dev/zero | tail > /dev/null'
echo "exit code $? (137 = killed by the OOM killer, so the limit is enforced)"
docker run --rm --memory 512m --memory-swap 512m "$image" sh -c 'head -c 402653184 /dev/zero | tail > /dev/null'
echo "control at 0.75 times the limit: exit code $?"

echo
echo "== disk on the named volume, ${rate} MB/s limit, 400 MiB each"
docker run --rm "${io[@]}" -v "$volume:/work" "$image" sh -c '
  dd if=/dev/zero of=/work/direct bs=1M count=400 oflag=direct 2>&1 | tail -1 | sed "s/^/write, direct:  /"
  dd if=/dev/zero of=/work/buffered bs=1M count=400 conv=fsync 2>&1 | tail -1 | sed "s/^/write, fsync:   /"
  dd if=/work/direct of=/dev/null bs=1M iflag=direct 2>&1 | tail -1 | sed "s/^/read, direct:   /"
'
echo "-- the same without a rate limit"
docker run --rm -v "$volume:/work" "$image" sh -c '
  dd if=/dev/zero of=/work/direct bs=1M count=400 oflag=direct 2>&1 | tail -1 | sed "s/^/write, direct:  /"
  dd if=/dev/zero of=/work/buffered bs=1M count=400 conv=fsync 2>&1 | tail -1 | sed "s/^/write, fsync:   /"
  dd if=/work/direct of=/dev/null bs=1M iflag=direct 2>&1 | tail -1 | sed "s/^/read, direct:   /"
'
docker volume rm "$volume" > /dev/null

echo
echo "== in-memory volume: --tmpfs /work:size=1g inside --memory 2g"
docker run --rm --memory 2g --memory-swap 2g --tmpfs /work:size=1g "$image" sh -c '
  df -h /work | tail -1
  dd if=/dev/zero of=/work/f bs=1M count=400 2>&1 | tail -1 | sed "s/^/write:  /"
  awk "/^shmem /{printf \"charged to the container as shmem: %d MiB\n\", \$2/1048576}" /sys/fs/cgroup/memory.stat
  dd if=/dev/zero of=/work/g bs=1M count=800 2>&1 | tail -1 | sed "s/^/past the size: /"
'
