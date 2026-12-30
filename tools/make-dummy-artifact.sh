#!/usr/bin/env bash
# Writes the bootstrap artifact used to prove the channel works. Deterministic:
# the same bytes, and the same sha256, every run.
set -euo pipefail
out="${1:-ghimd-0.0.0-bootstrap-x86_64.img}"
bytes="${2:-65536}"
python3 -c "import sys; sys.stdout.buffer.write(bytes((i*7+13)%256 for i in range($bytes)))" > "$out"
sha256sum "$out"
