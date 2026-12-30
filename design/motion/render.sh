#!/bin/bash
set -eo pipefail
cd "$(dirname "$0")"
bin=$(mktemp)
trap 'rm -f "$bin"' EXIT
g++ -O3 -fopenmp glass.cpp -o "$bin"
OMP_NUM_THREADS=6 "$bin" | ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s 1440x810 -r 30 -i - -vf 'format=gbrp,split[a][b];[b]gblur=sigma=12[g];[a][g]blend=all_mode=screen:all_opacity=0.24,format=yuv420p' -threads 3 -c:v libx264 -crf 16 -movflags faststart prism.mp4
