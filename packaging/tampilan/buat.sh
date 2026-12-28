#!/bin/bash
# Makes the pictures of the app again: see README.md. buat.sh [folder] [part of the full size, for a try: 0.25]
set -euo pipefail
PART="${2:-1}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
if [ -n "${1:-}" ]; then mkdir -p "$1"; ASSETS="$(cd "$1" && pwd)"; ICON="$ASSETS"; else ASSETS="$ROOT/app/ui/assets"; ICON="$ROOT/packaging"; fi
cd "$ROOT/packaging/tampilan"
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
[ -d bahan ] || node ambil-bahan.mjs
mkdir -p render
size() { awk "BEGIN { print int($1 * $PART) }"; }
scene() { "$BLENDER" -b --python-exit-code 1 -P "$@" 2>&1 | grep -E "^(SELESAI|SUDUT)|Error:"; }
convert() { ffmpeg -nostdin -v error -y "$@"; }
webp() { convert -i "$1" "${@:3}" -c:v libwebp -quality 84 "$ASSETS/$2.webp"; }

scene pohon.py -- "$(size 1920)" "$(size 200)"
scene bahan.py -- label "$(size 1200)" 48
scene bahan.py -- tombol "$(size 720)" 64
scene bahan.py -- logo "$(size 768)" 64

# Light that spills a little, in the colour of embers. $3: how far.
glow() {
  convert -i "render/$1.png" -filter_complex "format=gbrp,split=3[a][b][c];[b]curves=all=0/0 0.55/0 1/1,gblur=sigma=$3,colorchannelmixer=rr=1.0:gg=0.72:bb=0.34[g];[c]curves=all=0/0 0.62/0 1/1,gblur=sigma=$(($3 * 4)),colorchannelmixer=rr=1.0:gg=0.55:bb=0.18[h];[a][g]blend=all_mode=screen:all_opacity=0.7[x];[x][h]blend=all_mode=screen:all_opacity=0.7" "render/$2.png"
}
glow gelap gelap-pendar 16; glow terang terang-pendar 16; glow redup redup-pendar 8
webp render/gelap-pendar.png gelap; webp render/terang-pendar.png terang; webp render/redup-pendar.png redup
convert -i render/urut.png -vf "format=gray,gblur=sigma=9,format=rgb24" -c:v libwebp -quality 92 "$ASSETS/urut.webp"
webp render/label.png label
# A little darker, so that light words on it can be read.
webp render/tombol.png tombol -vf "colorchannelmixer=rr=0.8:gg=0.79:bb=0.78" -pix_fmt rgba
convert -i render/logo.png -filter_complex "[0]split=3[a][b][m];[m]alphaextract[al];[b]format=gbrp,curves=all=0/0 0.6/0 1/1,gblur=sigma=16,colorchannelmixer=rr=1.0:gg=0.62:bb=0.22[g];[a]format=gbrp[aa];[aa][g]blend=all_mode=screen:all_opacity=0.8[x];[x][al]alphamerge[y];[y]scale=512:512:flags=lanczos" -pix_fmt rgba "$ICON/icon.png"
echo "Selesai: $ASSETS"
