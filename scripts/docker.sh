#!/usr/bin/env bash
set -euo pipefail

if docker version > /dev/null 2>&1; then
  exec docker "$@"
fi

if getent group docker | cut -d: -f4 | tr ',' '\n' | grep -qx "$(id -un)"; then
  quoted=''
  for argument in "$@"; do
    quoted+=" '${argument//\'/\'\\\'\'}'"
  done
  exec sg docker -c "docker$quoted"
fi

exec docker "$@"
