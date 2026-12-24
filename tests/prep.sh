#!/bin/bash
# Makes two throwaway copies of the extension for the tests (never shipped):
#   /tmp/rt-free  the real build, with "tabs" granted up front (headless Chrome can't click Allow)
#   /tmp/rt-pro   the same, with pro.js's TEST_BYPASS switched on so Pro features can be exercised
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf /tmp/rt-free /tmp/rt-pro
for d in /tmp/rt-free /tmp/rt-pro; do
  mkdir -p $d && (cd "$SRC" && git ls-files -co --exclude-standard | grep -v '^tests/\|^store/\|^\.git' | tar -cf - -T -) | tar -xf - -C $d
  python3 - "$d" <<'PY'
import json, sys
d = sys.argv[1]
m = json.load(open(d + '/manifest.json')); m['permissions'].append('tabs'); m['optional_permissions'].remove('tabs')
json.dump(m, open(d + '/manifest.json', 'w'), indent=2)
p = d + '/js/perms.js'; s = open(p).read()
s = s.replace("export async function ask({ permissions = [], origins = [] } = {}) {", "export async function ask({ permissions = [], origins = [] } = {}) {\n  return has({ permissions, origins }); // TEST COPY ONLY")
open(p, 'w').write(s)
PY
done
sed -i 's/^const TEST_BYPASS = false;/const TEST_BYPASS = true; \/\/ TEST COPY ONLY/' /tmp/rt-pro/js/pro.js
grep -q "TEST_BYPASS = true" /tmp/rt-pro/js/pro.js && echo "test copies ready"
