#!/bin/zsh
set +e

CMD_FILE="$1"
if [ -z "$CMD_FILE" ] || [ ! -f "$CMD_FILE" ]; then
  echo "[agy-cap] missing command file" >&2
  exit 1
fi

OUT_DIR="/tmp/agy-cmd-output"
mkdir -p "$OUT_DIR"
OUT_FILE="${OUT_DIR}/out-$(date +%Y%m%d-%H%M%S)-$$.log"

# Run command in current working directory, capturing stdout + stderr
zsh "$CMD_FILE" >"$OUT_FILE" 2>&1
EC=$?
rm -f "$CMD_FILE"

BYTES=$(wc -c < "$OUT_FILE" | tr -d ' ')
LINES=$(wc -l < "$OUT_FILE" | tr -d ' ')

MAX_BYTES=12288
MAX_LINES=120

if [ "$BYTES" -le "$MAX_BYTES" ] && [ "$LINES" -le "$MAX_LINES" ]; then
  cat "$OUT_FILE"
  rm -f "$OUT_FILE"
else
  KB=$(( (BYTES + 1023) / 1024 ))
  head -n 60 "$OUT_FILE"
  echo ""
  echo "... [输出过长已自动截断：共 ${LINES} 行 / ${KB} KB；完整日志已落盘到 ${OUT_FILE}，如需细节请用 grep/sed/head 精准提取] ..."
  echo ""
  tail -n 40 "$OUT_FILE"
fi

# Opportunistically clean logs older than 1 day
find "$OUT_DIR" -type f -mtime +1 -delete 2>/dev/null || true

exit $EC
