#!/usr/bin/env bash
# Builds dist/tes-mesin-pob.zip, the self-test for the player's Windows laptop.
# The same sources always give the same zip. PoB itself is not in it.
# Needs python3 with venv, zip, and the LuaJIT headers from setup-dev.sh.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dev="$root/.dev"
zig_version=0.17.1

if [ ! -f "$dev/luajit/src/lua.h" ]; then
	echo "Run scripts/setup-dev.sh first: .dev/luajit is missing" >&2
	exit 1
fi

zig=("$dev/zig/bin/python" -m ziglang)
if [ "$("${zig[@]}" version 2>/dev/null)" != "$zig_version" ]; then
	echo "Installing Zig $zig_version"
	python3 -m venv --clear "$dev/zig"
	"$dev/zig/bin/pip" install --quiet --disable-pip-version-check "ziglang==$zig_version"
fi
export ZIG_GLOBAL_CACHE_DIR="$dev/zig-cache" ZIG_LOCAL_CACHE_DIR="$dev/zig-cache"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
package="$work/package"
mkdir -p "$package/engine/lua" "$package/engine/vendor"

(cd "$root/engine/host" && "${zig[@]}" cc -target x86_64-windows-gnu -std=gnu17 -O2 -s -Wall -Wextra \
	-I "$dev/luajit/src" -o "$work/pobhost.exe" pobhost.c pobhost.rc -lole32 -lshell32 -luuid -lntdll)
cp "$work/pobhost.exe" "$package/Tes Mesin PoB.exe"
cp "$root"/engine/lua/{selftest,stubs,api,craft,lookup,trade,levelup,flasks}.lua "$package/engine/lua/"
cp "$root"/engine/vendor/* "$package/engine/vendor/"
cp "$root"/tests/fixtures/reference.{xml,json} "$package/"
sed 's/$/\r/' "$root/packaging/BACA DULU.txt" >"$package/BACA DULU.txt"

# One fixed time and order, so that nothing but the contents decides what the zip looks like.
export TZ=UTC
find "$package" -exec touch --date=2026-01-01 {} +
(cd "$package" && find . -type f | LC_ALL=C sort | zip -q -X "$work/package.zip" -@)
mkdir -p "$root/dist"
mv "$work/package.zip" "$root/dist/tes-mesin-pob.zip"
