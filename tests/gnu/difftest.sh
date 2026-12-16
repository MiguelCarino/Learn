#!/usr/bin/env bash
# Carino Learn — compare the GNU sandbox (js/gnu) with real GNU tools.
#
#   tests/gnu/difftest.sh tests/gnu/cases/engine.txt [more cases files...]
#
# For each cases file: runs every case in the sandbox (node 22 in podman),
# then in a Fedora container holding the same seed tree (same paths, modes
# and times; hostname gnu; user learner, uid 1000; TZ=UTC; LC_ALL=C.UTF-8;
# COLUMNS=80), and prints the cases whose stdout, stderr or exit status
# differ. Results go to $DIFFTEST_OUT (default: <scratch>/difftest).
# The Fedora image with the extra tools is built once and cached as
# localhost/gnu-difftest (delete it with `podman rmi localhost/gnu-difftest`
# to rebuild). Needs podman. Exit status 1 when any case differs.
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "usage: $0 CASES.txt [CASES.txt...]" >&2
  exit 2
fi

here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
DIFFTEST_OUT=${DIFFTEST_OUT:-${TMPDIR:-/tmp}/gnu-difftest}
out=$DIFFTEST_OUT
mkdir -p "$out"
image=localhost/gnu-difftest
node_image=docker.io/library/node:22-alpine
fedora_image=registry.fedoraproject.org/fedora:latest

if ! podman image exists "$image"; then
  echo "difftest: building $image (once)..." >&2
  podman build -q -t "$image" -f - "$out" >/dev/null <<EOF
FROM $fedora_image
RUN dnf install -y --setopt=install_weak_deps=False diffutils patch findutils which gawk bc time cpio sharutils \\
      util-linux coreutils grep sed tar gzip && dnf clean all \\
 && useradd -u 1000 -m learner && usermod -aG wheel learner
EOF
fi

status=0
for cases in "$@"; do
  name=$(basename "$cases" .txt)
  cp "$cases" "$out/$name.cases.txt"
  podman run --rm -i --security-opt label=disable -v "$repo:/w:ro" -v "$out:/o" -w /w "$node_image" \
    node /w/tests/gnu/difftest.js sandbox "/o/$name.cases.txt" "/o/$name"
  podman run --rm --security-opt label=disable --hostname gnu -v "$out:/d" "$image" bash "/d/$name.real.sh"
  podman run --rm -i --security-opt label=disable -v "$repo:/w:ro" -v "$out:/o" -w /w "$node_image" \
    node /w/tests/gnu/difftest.js compare "/o/$name" || status=1
done
exit $status
