#!/usr/bin/env python3
"""Build assets/lesson-search-index.json from lessons/*.html.

One entry per lesson: id, title, module, url, text (transcript/content,
capped). Run from repo root: python3 scripts/build_lesson_search_index.py
"""
import glob
import html
import json
import os
import re

CAP = 3000


def clean(s):
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def first(pattern, s):
    m = re.search(pattern, s, re.S)
    return clean(m.group(1)) if m else ""


entries = []
for path in sorted(glob.glob("lessons/*.html")):
    s = open(path, encoding="utf-8", errors="ignore").read()
    lid = os.path.basename(path)[:-5]
    title = first(r"<h1[^>]*>(.*?)</h1>", s) or lid
    meta = first(r'lesson-meta-line">(.*?)</p>', s)
    module = meta.split(", Lesson")[0] if meta else ""
    if not module:
        module = first(r">((?:Module|Chapter)\s+\d+[^<]*)</a>", s)
    text = first(r'id="studio-transcript-full-[^"]*">(.*?)</details>', s)
    if len(text) < 200:
        main = re.search(r"<main[^>]*>(.*?)</main>", s, re.S)
        text = clean(main.group(1)) if main else clean(s)
    entries.append({
        "id": lid,
        "title": title,
        "module": module,
        "url": "lessons/" + lid,
        "text": text[:CAP],
    })

out = "assets/lesson-search-index.json"
with open(out, "w", encoding="utf-8") as fh:
    json.dump({"entries": entries}, fh, ensure_ascii=False, separators=(",", ":"))
print(out, len(entries), "lessons", os.path.getsize(out), "bytes")
