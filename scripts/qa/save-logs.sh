#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "usage: scripts/qa/save-logs.sh <folder on qa-logs> <file or folder>..." >&2
  exit 64
fi

folder="${1%/}"
shift
remote="${QA_LOGS_REMOTE:-origin}"
branch=qa-logs

case "$folder" in
  '' | /* | *..* | .git*)
    echo "save-logs: \"$folder\" is not a folder inside $branch" >&2
    exit 64
    ;;
esac

for path in "$@"; do
  if [ ! -e "$path" ]; then
    echo "save-logs: $path does not exist" >&2
    exit 66
  fi
done

gitleaks="${GITLEAKS:-gitleaks}"
if ! command -v "$gitleaks" > /dev/null; then
  echo "save-logs: $gitleaks is not installed, so the files cannot be checked for secrets; nothing was saved" >&2
  exit 69
fi
for path in "$@"; do
  if ! "$gitleaks" dir --no-banner --redact --log-level warn "$path"; then
    echo "save-logs: $path seems to hold a secret; nothing was saved" >&2
    exit 65
  fi
done

work="$(mktemp -d)"
trap 'git worktree remove --force "$work" 2> /dev/null || true; rm -rf "$work"' EXIT

for attempt in 1 2 3 4 5; do
  if git ls-remote --exit-code --heads "$remote" "$branch" > /dev/null; then
    git fetch --quiet "$remote" "$branch"
    start="$(git rev-parse FETCH_HEAD)"
  else
    start="$(git commit-tree -m 'chore(qa): start the kept logs' "$(git hash-object -w -t tree /dev/null)")"
  fi
  git worktree add --quiet --detach "$work" "$start"
  if [ -e "$work/$folder" ]; then
    echo "save-logs: $folder is already on $branch; a kept log is never replaced" >&2
    exit 65
  fi
  mkdir -p "$work/$folder"
  cp -R "$@" "$work/$folder/"
  git -C "$work" add --all
  git -C "$work" commit --quiet -m "chore(qa): $folder"
  if git -C "$work" push --quiet "$remote" "HEAD:refs/heads/$branch"; then
    echo "saved to $branch at $(git -C "$work" rev-parse --short HEAD): $folder"
    exit 0
  fi
  echo "save-logs: push $attempt of 5 did not land; fetching again" >&2
  git worktree remove --force "$work"
done

echo "save-logs: could not push to $branch" >&2
exit 1
