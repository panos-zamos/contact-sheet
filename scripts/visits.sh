#!/usr/bin/env bash
set -euo pipefail

# Who arrived at the sheet, and when.
#
#   ./scripts/visits.sh [days]     # default 14
#
# Issue #22, option 1. The app records nothing about a visitor who only looks:
# `GET /api/nodes` reads the session and never creates one, so a reader who
# opens the sheet and leaves costs no row and no cookie. The proxy is therefore
# the one place an arrival can be seen, and `deploy/Caddyfile.sheet` switches on
# an access log for that site alone.
#
# WHAT THIS COUNTS
#
# A page load, not a request. One visit draws the page and then fetches twenty
# bundles, so a count of lines counts the browser and not the person. Only
# `GET /` and `GET /key` with status 200 are counted, and every other line stays
# in the file for the day a question needs it.
#
# Robots are counted apart and never mixed in. The list below is short on
# purpose: it catches the agents that name themselves, and nothing that hides.
# A robot that lies about its agent is counted as an arrival, so read the
# numbers as an upper bound.
#
# WHAT IT CANNOT TELL YOU
#
# Who came back. Caddy masks the address to a /24 before the line is written, so
# two readers behind one carrier look like one, and one reader on a phone that
# moves looks like two. That is the trade this option was chosen for: the file
# holds no cookie, no whole address and nothing that names a person. For the
# question "does anybody come at all", a /24 a day is enough.
#
# The parsing runs here and not on the droplet, which has no jq.

DAYS="${1:-14}"
HOST="${DROPLET_HOST:-root@holisticagency.com}"
# The current file and every rolled one. Caddy renames a rolled file to
# sheet-access-<timestamp>.log, so a glob on the whole name misses the
# history and reports only the days since the last roll.
LOG='/data/sheet-access*.log'

ssh -o ConnectTimeout=15 "$HOST" \
  "docker exec a-apps-caddy sh -c \"cat ${LOG} 2>/dev/null\"" \
  | DAYS="$DAYS" python3 -c '
import json, os, sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

days = int(os.environ["DAYS"])
since = datetime.now(timezone.utc) - timedelta(days=days)

ROBOTS = ("bot", "crawl", "spider", "slurp", "curl", "wget", "python-requests",
          "headless", "monitor", "uptime", "scan", "probe", "checker", "fetch")
PAGES = ("/", "/key")

people = defaultdict(set)      # day -> masked addresses
loads = Counter()              # day -> page loads
robots = Counter()             # agent -> hits
recent = []                    # the last arrivals
other = Counter()              # every path that is not a page

for line in sys.stdin:
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        rec = json.loads(line)
    except ValueError:
        continue
    req = rec.get("request") or {}
    if rec.get("logger") != "http.log.access.log0":
        continue
    when = datetime.fromtimestamp(rec["ts"], timezone.utc)
    if when < since:
        continue
    uri = req.get("uri", "")
    agent = (req.get("headers", {}).get("User-Agent") or [""])[0]
    lower = agent.lower()
    if any(name in lower for name in ROBOTS):
        robots[agent[:60] or "(no agent)"] += 1
        continue
    if req.get("method") != "GET" or rec.get("status") != 200:
        continue
    if uri not in PAGES:
        other[uri.split("?")[0]] += 1
        continue
    day = when.strftime("%Y-%m-%d")
    ip = req.get("client_ip") or req.get("remote_ip") or "?"
    people[day].add(ip)
    loads[day] += 1
    recent.append((when, ip, uri, agent[:48]))

print(f"Arrivals at sheet.holisticagency.com, last {days} day" + ("" if days == 1 else "s"))
print()
if not loads:
    print("  Nobody has loaded the page yet.")
else:
    print("  Day            Loads  Networks")
    for day in sorted(loads):
        print(f"  {day:<12} {loads[day]:>6} {len(people[day]):>9}")
    print()
    total = sum(loads.values())
    nets = len(set().union(*people.values()))
    s1 = "" if total == 1 else "s"
    s2 = "" if nets == 1 else "s"
    print(f"  {total} load{s1} from {nets} network{s2}")
    print()
    print("The last ten:")
    for when, ip, uri, agent in sorted(recent)[-10:]:
        print(f"  {when:%Y-%m-%d %H:%M} {ip:<16} {uri:<6} {agent}")

if robots:
    print()
    print(f"Robots, counted apart ({sum(robots.values())} hits):")
    for agent, hits in robots.most_common(6):
        print(f"  {hits:>5}  {agent}")
'
