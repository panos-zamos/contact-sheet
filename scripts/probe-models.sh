#!/usr/bin/env bash
# Does any model populate progress or preview? Same poll loop, three models.
set -uo pipefail
BASE="https://api.bfl.ai/v1"
cd /home/panos/code/incubator/contact-sheet
set -a; . ./.env.local; set +a
api() { curl -sS -H "x-key: $BFL_API_KEY" "$@"; }

probe() {  # $1 = endpoint, $2 = json body
  echo "=================== $1 ==================="
  local post; post=$(api -X POST "$BASE/$1" -H 'Content-Type: application/json' -d "$2")
  local url; url=$(echo "$post" | jq -r '.polling_url // empty')
  if [ -z "$url" ]; then echo "  POST rejected: $(echo "$post" | head -c 200)"; return; fi
  local sawpr=NO sawpv=NO states="" st pr pv n=0
  local t0; t0=$(date +%s.%N)
  for i in $(seq 1 400); do
    local r; r=$(api "$url")
    st=$(echo "$r" | jq -r '.status // "?"')
    pr=$(echo "$r" | jq -r 'if .progress == null then "-" else (.progress|tostring) end')
    pv=$(echo "$r" | jq -r 'if .preview == null then "-" else "YES" end')
    [ "$pr" != "-" ] && sawpr="$pr"
    [ "$pv" != "-" ] && sawpv=YES
    case "$states" in *"$st"*) ;; *) states="$states $st" ;; esac
    n=$i
    case "$st" in Ready|Error|"Request Moderated"|"Content Moderated"|"Task not found") break ;; esac
    sleep 0.25
  done
  printf "  polls=%-4s elapsed=%.1fs  states:%s\n" "$n" "$(echo "$(date +%s.%N) - $t0" | bc)" "$states"
  printf "  progress ever non-null: %s\n  preview ever non-null : %s\n" "$sawpr" "$sawpv"
}

probe "flux-dev"     '{"prompt":"a brass sextant on a chart table, intricate engraving","width":1024,"height":1024,"steps":50}'
probe "flux-2-flex"  '{"prompt":"a brass sextant on a chart table, intricate engraving","width":1024,"height":1024,"steps":50}'
probe "flux-pro-1.1" '{"prompt":"a brass sextant on a chart table, intricate engraving","width":1024,"height":1024}'
