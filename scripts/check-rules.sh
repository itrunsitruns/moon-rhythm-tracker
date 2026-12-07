#!/usr/bin/env bash
# Golden-path rules (docs/moonyou-golden-path-lean.md, AGENTS.md).
# Any hit fails the build; each message says how to fix it.
set -u
cd "$(dirname "$0")/.."
fail=0

hit() { # $1 = message, rest = grep args
  local msg="$1"; shift
  local out
  out=$(grep -rnE "$@" src 2>/dev/null)
  if [ -n "$out" ]; then
    echo "✗ $msg"
    echo "$out" | sed 's/^/    /'
    echo
    fail=1
  fi
}

# 1) No skipped or focused tests.
hit "不准跳過測試，請修好或刪掉該測試 (no .skip/.only/xit/xdescribe/test.todo)" \
  '(\.(skip|only)\(|\bxit\(|\bxdescribe\(|\btest\.todo\()' --include='*.js' --include='*.jsx'

# 2) No UTC date strings for calendar days.
hit "日期請用 src/cycle.js 的 isoDate (toISOString().split gives the UTC day, one day early in UTC+ zones)" \
  'toISOString\(\)\.split' --include='*.js' --include='*.jsx'

# 3) Ovulation day has one source.
hit "排卵日只能由 src/cycle.js 計算 (use getOvulationDay / isInFertileWindow)" \
  'cycleLen *- *14' --include='*.js' --include='*.jsx' --exclude='cycle.js'

if [ "$fail" -ne 0 ]; then
  echo "check:rules failed."
  exit 1
fi
echo "check:rules passed."
