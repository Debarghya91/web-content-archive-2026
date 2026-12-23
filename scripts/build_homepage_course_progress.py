#!/usr/bin/env python3
"""Build the compact course-progress data used on the homepage.

The dashboard remains the single source of truth. This extracts only the
fields needed to render its Progress by course table, so signed-in learners
who have started learning do not need the full dashboard payload on Home.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
dashboard = (ROOT / "dashboard.html").read_text(encoding="utf-8")
match = re.search(r"var PA_DASH_DATA = (\{.*?\});\nwindow\.PA_DASH_DATA", dashboard, re.S)
if not match:
    raise SystemExit("PA_DASH_DATA not found in dashboard.html")
data = json.loads(match.group(1))
compact = {
    "totals": {"lessons": data["totals"]["lessons"]},
    # Arrays keep this signed-in-only payload small; learner-sync expands
    # them back to the dashboard schema before merging progress.
    "modules": [[module["id"], module["lessons"]] for module in data["modules"]],
    "lessonOrder": [[lesson["id"], lesson["ch"]] for lesson in data["lessonOrder"]],
    "courses": data["courses"],
    "tests": [],
    "simulators": [],
}
out = ROOT / "assets" / "homepage-course-progress.json"
out.write_text(json.dumps(compact, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote {out} ({out.stat().st_size} bytes, {len(compact['courses'])} courses)")
