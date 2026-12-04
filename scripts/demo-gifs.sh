#!/usr/bin/env bash
# Turns docs/media/raw/*.webm and *.png from scripts/record-demo.mjs into the README's GIFs and JPEGs.
set -euo pipefail
cd docs/media
gif() { # gif <input-args> <video> <speed-filter> <width> <out>
  ffmpeg -loglevel error -y $1 -i "raw/$2.webm" \
    -vf "$3,fps=8,scale=$4:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=5" \
    "$5.gif"
}
gif "-sseof -34" vr-quest3 "setpts=PTS" 720 vr-quest3   # the VR part, after the city loads
gif "-sseof -14" vr-desktop "setpts=PTS" 720 vr-street
gif "" website "setpts=0.5*PTS" 720 website
gif "" mobile "setpts=0.33*PTS" 300 mobile
for f in *.png; do
  case "$f" in mobile-*) w=390 ;; *) w=1280 ;; esac
  ffmpeg -loglevel error -y -i "$f" -vf "scale=$w:-1" -q:v 4 "${f%.png}.jpg" && rm "$f"
done
