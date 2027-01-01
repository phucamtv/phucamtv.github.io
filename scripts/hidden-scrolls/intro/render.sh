#!/usr/bin/env bash
# Renders the welcome film of /games/ (lamb.blood) with Bloodshot, then writes
# assets/games/intro/lamb.mp4 and lamb.webp, the still: its last frame.
#
#   scripts/hidden-scrolls/intro/render.sh path/to/bloodshot
#
# The argument is a checkout of https://github.com/anomalyco/bloodshot set up as
# its docs/setup.md says (`./scripts/bloodshot setup`). Made with commit d38ad2d
# and Blood 0.0.29. It path traces on the CPU: about 25 minutes on 4 cores.
# Also needs ffmpeg with libx264 and libwebp.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
out=$here/../../../assets/games/intro
bloodshot=$(cd "${1:?usage: render.sh <bloodshot checkout>}" && pwd)

mkdir -p "$bloodshot/src/examples/studies" "$out"
cp "$here/lamb.blood" "$bloodshot/src/examples/studies/phucam_lamb.blood"
master=$bloodshot/target/phucam_lamb.rgb.mov
(cd "$bloodshot" && ./scripts/bloodshot build phucam_lamb &&
  BLOODSHOT_TRACE=cpu ./target/phucam_lamb --size 960x540 --scale 1 --fps 30 --render "$master")

# H.264 that Safari plays: yuv420p, tagged BT.709, index first
ffmpeg -v error -y -i "$master" -an \
  -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p \
  -c:v libx264 -preset veryslow -crf 21 -profile:v high -level 3.1 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -movflags +faststart "$out/lamb.mp4"
ffmpeg -v error -y -sseof -0.034 -i "$master" -frames:v 1 -c:v libwebp -quality 88 "$out/lamb.webp"
ls -l "$out"
