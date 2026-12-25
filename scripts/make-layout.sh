#!/usr/bin/env bash
# Builds .dev/pob-installed/, a flat folder like an installed PoB, from the
# sources in .dev/pob/. What is shipped is decided by PoB's own manifest.cfg.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

python3 -I - "$root/.dev/pob" "$root/.dev/pob-installed" <<'PY'
import configparser
import pathlib
import re
import shutil
import sys
from fnmatch import fnmatch

source, target = map(pathlib.Path, sys.argv[1:])

config = configparser.ConfigParser()
with open(source / "manifest.cfg", encoding="utf-8") as file:
    config.read_file(file)


def option(section, name):
    entries = config.get(section, name, fallback="").split(",")
    return [entry.strip() for entry in entries if entry.strip()]


def is_shipped(section, path):
    """The same rules as PoB's update_manifest.py. `path` is relative to the repository."""

    def named(name):
        return any(fnmatch(path.name, pattern) for pattern in option(section, name))

    def inside(name):
        return any(path.is_relative_to(directory) for directory in option(section, name))

    if option(section, "include-files") and not named("include-files"):
        return False
    if option(section, "include-directories") and not inside("include-directories"):
        return False
    return not named("exclude-files") and not inside("exclude-directories")


shutil.rmtree(target, ignore_errors=True)
for section in config.sections():
    base = source / config[section]["path"]
    # The default section only lists files that sit next to manifest.cfg.
    for path in base.glob("*.*" if base == source else "**/*.*"):
        if path.is_file() and is_shipped(section, path.relative_to(source)):
            installed = target / str(path.relative_to(base)).replace("{space}", " ")
            installed.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, installed)

# An installed manifest names its branch and platform. Without them PoB takes
# the folder for a source checkout and switches to developer mode.
manifest = (source / "manifest.xml").read_text(encoding="utf-8")
manifest, stamped = re.subn(
    r'(<Version number="[^"]+") />', r'\1 branch="master" platform="win32" />', manifest
)
if stamped != 1:
    sys.exit("manifest.xml: expected exactly one <Version number=... /> element")
(target / "manifest.xml").write_text(manifest, encoding="utf-8")

# PoB takes a folder with this file for an installed copy, and one without it for a portable one.
(target / "installed.cfg").touch()
PY
