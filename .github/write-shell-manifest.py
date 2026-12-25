#!/usr/bin/env python3
"""Write SHA256 manifest of the offline shell after BUILD substitution."""
import hashlib
import json
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
sw = (root / "sw.js").read_text(encoding="utf-8")
build_match = re.search(r"const BUILD = '([^']*)'", sw)
if not build_match:
    raise SystemExit("sw.js BUILD is missing")
block = sw.split("const files = [", 1)[1].split("];", 1)[0]
files = re.findall(r"'([^']+)'", block)
if not files:
    raise SystemExit("sw.js files list is empty")

manifest = {"build": build_match.group(1), "files": {}}
for name in files:
    data = (root / name).read_bytes()
    manifest["files"][name] = hashlib.sha256(data).hexdigest()

(root / "shell-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print(f"shell-manifest.json {len(files)} files build={manifest['build']}")
