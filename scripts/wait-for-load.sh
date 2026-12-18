#!/usr/bin/env bash
set -euo pipefail

limit="${MAX_LOAD:-4}"

until awk -v limit="$limit" '{ exit !($1 <= limit) }' /proc/loadavg; do
  echo "wait-for-load: the 1-minute load is $(cut -d ' ' -f 1 /proc/loadavg), above $limit; waiting" >&2
  sleep "${LOAD_POLL_SECONDS:-20}"
done

if [ "$#" -gt 0 ]; then
  exec nice -n 19 "$@"
fi
