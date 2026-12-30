#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
g++ -std=c++17 -O3 -ffast-math -fopenmp lighting.cpp -o "$work/light"
ffmpeg -loglevel error -threads 2 -i "$1" -f rawvideo -pix_fmt rgb24 - |
 OMP_NUM_THREADS=4 "$work/light" |
 ffmpeg -loglevel error -f rawvideo -pix_fmt rgb24 -s 1600x900 -r 30 -i - \
 -vf 'scale=1440:810:flags=lanczos,format=yuv420p' -threads 4 -c:v libx264 -preset medium -crf 19 -movflags faststart "$work/prism-loop.mp4"
ffmpeg -loglevel error -i "$work/prism-loop.mp4" -frames:v 1 -quality 94 "$work/poster.webp"
mv "$work/prism-loop.mp4" "$work/poster.webp" .
