#!/usr/bin/env bash
# Full build: frames (headless Chromium) → soundtrack (Node synth) → mux at -14 LUFS.
#   ./build.sh            30 fps draft
#   ./build.sh 60 final   60 fps, writes out/leniwakluska-showcase.mp4
set -euo pipefail
cd "$(dirname "$0")"
FPS="${1:-30}"
NAME="${2:-draft}"
node tools/render.mjs --fps "$FPS" --out "frames-$FPS.mp4"
node tools/music.mjs
OUTFILE="out/leniwakluska-showcase.mp4"; [ "$NAME" = "final" ] || OUTFILE="out/showcase-$NAME-${FPS}fps.mp4"
ffmpeg -v error -y -i "out/frames-$FPS.mp4" -i out/soundtrack.wav -map 0:v -map 1:a -c:v copy \
  -af "loudnorm=I=-14:TP=-1.5:LRA=9" -ar 48000 -c:a aac -b:a 256k -shortest "$OUTFILE"
echo "→ $OUTFILE"
