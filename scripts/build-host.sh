#!/usr/bin/env bash
# Builds .dev/bin/pobhost, the host for Linux. `npm test` runs this first, so that
# the tests never use an old one. Needs what setup-dev.sh has made in .dev/.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dev="$root/.dev"

if [ ! -f "$dev/bin/lutf8lib.o" ] || [ ! -f "$dev/luajit/src/libluajit.a" ]; then
	echo "Run 'npm run setup' first: .dev/ is not complete" >&2
	exit 1
fi

gcc -std=gnu17 -O2 -Wall -Wextra -I "$dev/luajit/src" -o "$dev/bin/pobhost" \
	"$root/engine/host/pobhost.c" "$dev/bin/lutf8lib.o" "$dev/luajit/src/libluajit.a" -lm -ldl
