#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
g++ -std=c++17 -O3 -ffast-math -march=native -fopenmp crystal.cpp -o "$work/trace"
OMP_NUM_THREADS=${OMP_NUM_THREADS:-6} "$work/trace" |
 ffmpeg -loglevel error -f rawvideo -pix_fmt rgb24 -s 1600x900 -r 30 -i - \
 -filter_complex_threads 2 -filter_complex 'format=gbrp,split[a][b];[b]gblur=sigma=8[g];[a][g]blend=all_mode=screen:all_opacity=0.19,format=yuv420p' \
 -threads 3 -c:v libx264 -preset fast -crf 15 -movflags faststart "$work/crystal.mp4"
./finish.sh "$work/crystal.mp4"
