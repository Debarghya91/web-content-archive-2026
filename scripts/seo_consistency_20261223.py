#!/usr/bin/env python3
"""Align SEO-visible facts sitewide (23 Dec 2026).

Canonical: 15 domains, 103 modules, 918 lessons, 10 courses;
Integrated Rs 2,899, All-in-One Rs 3,699; nine years in payments,
12 years in IT; 10 simulators, 10 labs, 14 ISO 20022 exercises,
6 capstones, 572 situations, 500 interview questions plus a
320-item FAQ bank, 105 timed tests. Idempotent.
"""
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (old, new) applied to marketing HTML only, never lesson content.
GLOBAL = [
    ("2,999", "2,899"),          # stale Integrated price
    ("3,799", "3,699"),          # stale All-in-One price
    ("<b>Limited offer for a few hours only.</b>", ""),
    ("Limited offer for a few hours only. ", ""),
    ("at the limited offer price for a few hours only",
     "at the Christmas offer price"),
]

PER_FILE = {
    "changelog.html": [
        ("Last reviewed: 11 November 2026", "Last reviewed: 23 December 2026"),
        ("100 modules", "103 modules"),
        ("782 lessons", "918 lessons"),
        ("320 interview questions",
         "500 interview questions plus 320 FAQ items"),
    ],
    "about.html": [
        ("124 reusable payment scenarios, 320 interview-ready questions",
         "572 payment situations, 500 interview questions plus a "
         "320-item FAQ bank"),
    ],
    "course-map.html": [
        ("320 interview questions",
         "500 interview questions plus 320 FAQ items"),
    ],
    "404.html": [
        ("320 interview questions with model answers",
         "500 interview questions plus a 320-item FAQ bank with model answers"),
    ],
    "interview-prep.html": [
        ("See all 320 interview questions",
         "See all 500 interview questions plus the 320-item FAQ bank"),
    ],
    "payments-business-analyst-training.html": [
        ("320 interview questions",
         "500 interview questions plus a 320-item FAQ bank"),
    ],
    "situations.html": [
        ("The 320 interview questions test recall",
         "The 500 interview questions and 320-item FAQ bank test recall"),
    ],
    "scenarios.html": [
        ("23 cases with root cause, recovery action and UAT cases.",
         "23 detailed cases with root cause, recovery action and UAT cases, "
         "drawn from 124 reusable scenarios."),
    ],
    "methodology.html": [
        ("Around the lessons sit simulators, hands-on labs, ISO 20022 "
         "exercises, capstone projects, scenarios, interview questions "
         "and a timed test series.",
         "Around the lessons sit 10 simulators, 10 hands-on labs, "
         "14 ISO 20022 exercises, 6 capstone projects, 572 payment "
         "situations, 500 interview questions plus a 320-item FAQ bank "
         "and 105 timed tests."),
    ],
    "index.html": [
        ("with 9 years in payments and 12 years in IT",
         "with nine years in payments and 12 years in IT"),
        ("All-in-One ₹3,699 saves ₹5,990 vs ₹9,689 individually.",
         "All-in-One ₹3,699 saves ₹5,990 vs ₹9,689 individually "
         "(with Career Vault at ₹1,799)."),
    ],
    "pricing.html": [
        ("Save ₹3,299 $82.98", "Save ₹3,299 vs regular price $82.98"),
        ("vs regular price vs regular price", "vs regular price"),
    ],
}


def main():
    changed = {}
    for path in glob.glob(os.path.join(ROOT, "**", "*.html"), recursive=True):
        rel = os.path.relpath(path, ROOT)
        if rel.startswith(("lessons/", "mba-test-series/", "chapters/")):
            continue
        with open(path, encoding="utf-8", errors="ignore") as fh:
            text = original = fh.read()
        for old, new in GLOBAL:
            text = text.replace(old, new)
        for old, new in PER_FILE.get(rel, []):
            text = text.replace(old, new)
        if text != original:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(text)
            changed[rel] = sum(original.count(o) for o, _ in GLOBAL) + \
                sum(original.count(o) for o, _ in PER_FILE.get(rel, []))
    for rel, n in sorted(changed.items()):
        print(f"{rel}: {n} replacements")
    print(f"files changed: {len(changed)}")


if __name__ == "__main__":
    main()
