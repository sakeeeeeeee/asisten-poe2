#!/usr/bin/env bash
# Fetches the pinned PoB, LuaJIT and lua-utf8 sources into .dev/ and builds
# what Linux needs. Safe to run again: finished steps are skipped or no-ops.
# Needs git, gcc, make, python3, Node 22.18+ and zlib1g-dev.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dev="$root/.dev"

# PoB release 0.28.1 (not tagged upstream).
pob_commit=60e8e7c4b761f12421c6b883e17cf6fa7a94ab65
# The LuaJIT commit in PoB's own Dockerfile.
luajit_commit=2460b3ff93a1c955de3d62cfc825de7d68dc272e
# Tag 0.1.6, the release in PoB's own Dockerfile.
luautf8_commit=1bb70d45208d4033dcc75efee968be70534dd3ab

# fetch_pinned <directory> <url> <commit>
fetch_pinned() {
	local dir="$dev/$1" url="$2" commit="$3"
	if [ "$(git -C "$dir" rev-parse --verify --quiet HEAD 2>/dev/null)" = "$commit" ]; then
		return
	fi
	echo "Fetching $1 at $commit"
	git init --quiet "$dir"
	git -C "$dir" fetch --quiet --depth 1 "$url" "$commit"
	git -C "$dir" -c advice.detachedHead=false checkout --quiet --force "$commit"
}

mkdir -p "$dev/bin"
fetch_pinned pob https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git "$pob_commit"
fetch_pinned luajit https://github.com/LuaJIT/LuaJIT.git "$luajit_commit"
fetch_pinned luautf8 https://github.com/starwing/luautf8.git "$luautf8_commit"

make -C "$dev/luajit" --silent -j"$(nproc)" BUILDMODE=static >/dev/null
gcc -O2 -w -I "$dev/luajit/src" -c -o "$dev/bin/lutf8lib.o" "$dev/luautf8/lutf8lib.c"
gcc -std=gnu17 -O2 -Wall -Wextra -I "$dev/luajit/src" -o "$dev/bin/pobhost" \
	"$root/engine/host/pobhost.c" "$dev/bin/lutf8lib.o" "$dev/luajit/src/libluajit.a" -lm -ldl
