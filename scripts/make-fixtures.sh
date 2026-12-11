#!/usr/bin/env bash
# Builds a 20-minute test-pattern clip and copies it under every tape id, so the
# smoke test can play "tapes" without reaching the Internet Archive.
# Usage: scripts/make-fixtures.sh <out-dir>
set -euo pipefail
out="${1:-.smoke/fixtures}"
mkdir -p "$out"
clip="$out/_clip.mp4"
if [ ! -f "$clip" ]; then
  ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x240:rate=5 -f lavfi -i sine=frequency=330 -t 1200 \
    -c:v libx264 -preset ultrafast -crf 40 -pix_fmt yuv420p -c:a aac -b:a 16k -movflags +faststart "$clip"
fi
for id in $(grep -oE "id: '[^']+'" src/tv/channels.ts | cut -d"'" -f2); do cp "$clip" "$out/$id.mp4"; done
