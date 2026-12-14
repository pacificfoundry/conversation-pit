#!/usr/bin/env bash
# Turn a clip of burning logs into the firebox loop: public/media/fire.mp4.
#
#   scripts/make-fire.sh <clip.mp4> [crop] [seconds]
#
# crop is an ffmpeg crop (w:h:x:y) framing the flames, default the whole frame.
# The loop is the clip's first <seconds> (default 12) with its last second
# crossfaded into its first, so it repeats without a jump. Near-black is pushed
# to black: the firebox lays the footage on with additive blending, where black
# shows nothing. No sound.
set -euo pipefail
in=$1; crop=${2:-iw:ih:0:0}; len=${3:-12}
out=public/media/fire.mp4
mkdir -p public/media
ffmpeg -v error -y -i "$in" -t "$len" -filter_complex "
  [0:v]crop=$crop,scale=960:-2,fps=30,colorlevels=rimin=0.05:gimin=0.05:bimin=0.05,split[a][b];
  [a]trim=start=1,setpts=PTS-STARTPTS[body];
  [b]trim=end=1,setpts=PTS-STARTPTS[head];
  [body][head]xfade=transition=fade:duration=1:offset=$((len - 2)),format=yuv420p[v]" \
  -map '[v]' -an -c:v libx264 -preset slow -crf 25 -profile:v high -movflags +faststart "$out"
ls -la "$out"
