#!/bin/sh
# ============================================================================
# bot-rooms.sh — create bot rooms in bulk via POST /api/rooms
#
# Usage:
#   sh scripts/bot-rooms.sh [COUNT] [PREFIX]
#
#   COUNT   number of rooms to create        (default 10, max 4095 per prefix)
#   PREFIX  room-code prefix                 (default B -> codes B001..B0FF..)
#
# Env overrides:
#   JKLM_HOST  target base URL   (default http://127.0.0.1:3000;
#                                e.g. https://bp.mco.indevs.in)
#   JKLM_LANG  room language     (default fr)
#   JKLM_BOTS  bots per room     (default 7)
#   JKLM_DIFF  bot difficulty    (default hard: easy|medium|hard)
#
# Idempotent: codes are deterministic (PREFIX + hex index), so re-running
# never creates duplicates — existing rooms come back as {"code":..,"reused":true}.
# Rooms live in memory: they expire after 30 min without any human connected,
# and `bb restart` clears them all — just re-run this script afterwards.
# ============================================================================
set -u

COUNT=${1:-10}
PREFIX=${2:-B}
: "${JKLM_HOST:=http://127.0.0.1:3000}"
: "${JKLM_LANG:=fr}"
: "${JKLM_BOTS:=7}"
: "${JKLM_DIFF:=hard}"
export JKLM_HOST JKLM_LANG JKLM_BOTS JKLM_DIFF

case "$COUNT" in ''|*[!0-9]*) echo "usage: $0 [COUNT] [PREFIX] (COUNT must be a number)" >&2; exit 1 ;; esac
[ "$COUNT" -le 4095 ] || { echo "COUNT too big: keep <= 4095 per PREFIX (4-char codes)" >&2; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "curl not found" >&2; exit 1; }

# 8 requests in parallel; codes are PREFIX + uppercase-hex index (B001..B0FF, B100...)
seq 1 "$COUNT" | xargs -P 8 -I{} sh -c '
  prefix=$1; i=$2
  code=$(printf "%s%03X" "$prefix" "$i")
  out=$(curl -s -X POST "${JKLM_HOST}/api/rooms" \
    -H "Content-Type: application/json" \
    -d "{\"name\":\"Bot Arena #${i}\",\"language\":\"${JKLM_LANG}\",\"visibility\":\"public\",\"bots\":${JKLM_BOTS},\"botDifficulty\":\"${JKLM_DIFF}\",\"code\":\"${code}\"}")
  echo "#${i} ${out}"
' sh "$PREFIX" {}

echo "Done. Verify: curl -s ${JKLM_HOST}/api/rooms"
