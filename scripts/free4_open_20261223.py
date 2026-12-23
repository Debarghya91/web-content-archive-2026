#!/usr/bin/env python3
"""First 4 free lessons open without sign-in; remaining 4 free sign-in.
Idempotent. Updates access markup/script on free-lessons.html plus
sitewide copy/schema claims that all 8 required sign-in."""
import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
OPEN = ["iso-swift-intro", "payment-lifecycle", "screening", "investigation"]
GATED = ["payment-apis", "clearing-settlement", "correspondent-banking", "iso20022-vs-swift"]
TITLES = {
 "iso-swift-intro": ("ISO 20022 and SWIFT, without the confusion", "PT3M36S"),
 "payment-lifecycle": ("Where does a payment actually go after you press send?", "PT4M33S"),
 "screening": ("Accepted by the bank, but still not completed. Why?", "PT3M48S"),
 "investigation": ("Beneficiary says: money has not arrived. Now what?", "PT4M5S"),
 "payment-apis": ("API returned success. So why is there no settlement?", "PT4M5S"),
 "clearing-settlement": ("Clearing is not settlement. Mixing them breaks designs.", "PT4M8S"),
 "correspondent-banking": ("How does a bank pay into a country where it has no branch?", "PT3M37S"),
 "iso20022-vs-swift": ("ISO 20022 vs SWIFT: the interview question, answered properly", "PT4M16S"),
}
changed = []

def save(p, s, orig):
    if s != orig:
        p.write_text(s); changed.append(str(p.relative_to(ROOT)))

# ---- sitewide copy replacements (html/js, skip scripts dir) ----
REPL = [
 ("Free video lessons after free sign-in.", "First 4 free video lessons open without sign-in; 4 more after free sign-in."),
 ("8 free video lessons after free sign-in.", "8 free video lessons: first 4 open without sign-in, 4 more after free sign-in."),
 ("Watch 8 free lessons, about 31 minutes, after free sign-in.",
  "Watch 8 free lessons, about 31 minutes: the first 4 open without sign-in, the next 4 after free sign-in."),
 ("Start with the free video lessons after free sign-in.",
  "Start with the free video lessons: the first 4 open without sign-in."),
 ("The free video lessons are open after free sign-in",
  "The first 4 free video lessons are open without sign-in and the next 4 open after free sign-in"),
 ("the free video lessons are open after free sign-in",
  "the first 4 free video lessons are open without sign-in and the next 4 open after free sign-in"),
 ("The free video lessons stay open after free sign-in in full",
  "The first 4 free video lessons stay open without sign-in and the next 4 open after free sign-in"),
 ("The free video lessons stay open after free sign-in",
  "The first 4 free video lessons stay open without sign-in and the next 4 open after free sign-in"),
 ("Free payments learning is open after free sign-in through the free video lessons",
  "Free payments learning starts with 4 free video lessons open without sign-in, plus 4 more after free sign-in"),
 ("Only the free video lessons are free, open after free sign-in.",
  "Only the free video lessons are free: the first 4 open without sign-in, the next 4 after free sign-in."),
 ("Only the free video lessons are free after a free sign-in;",
  "The first 4 free video lessons are open without sign-in and the next 4 are free after a free sign-in;"),
 ("Free after free sign-in, before you choose a course.",
  "The first 4 open without sign-in and the next 4 after free sign-in, before you choose a course."),
 ("Free after a free sign-in, no card needed",
  "First 4 open without sign-in; next 4 after free sign-in, no card needed"),
 ("Free sign-in unlocks the full free set.",
  "The first 4 lessons are open now; free sign-in unlocks the remaining 4."),
 ("free lessons (free\n     sign-in)", "free lessons (first 4 open, next 4 free sign-in)"),
]
for p in ROOT.rglob("*"):
    if p.is_dir() or ".git" in p.parts or "scripts" in p.parts: continue
    if p.suffix.lower() not in {".html", ".js"}: continue
    if p.name in {"favicon.ico"}: continue
    orig = p.read_text(errors="ignore"); s = orig
    for a, b in REPL: s = s.replace(a, b)
    save(p, s, orig)

# cache-bust changed JS owners everywhere they are referenced
for js, ver in [("assets/bundles.js", "20261223free4open1"),
                ("assets/auth.js", "20261223free4open1"),
                ("assets/learner-sync.js", "20261223free4open1")]:
    if js in changed:
        for p in ROOT.rglob("*.html"):
            if ".git" in p.parts: continue
            orig = p.read_text(errors="ignore")
            s = re.sub(re.escape(js) + r"(\?v=[^\"']*)?", js + "?v=" + ver, orig)
            save(p, s, orig)

# ---- free-lessons.html structural access ----
p = ROOT / "free-lessons.html"; orig = p.read_text(); s = orig
s = s.replace(
 'content="Free payments learning: free payments video lessons from Payments Training Hub: why payments get stuck, accepted but not completed, beneficiary not received."',
 'content="8 free payments video lessons: first 4 open without sign-in, next 4 after free sign-in. ISO 20022, SWIFT, clearing, screening and investigations."')
s = s.replace(
 '"description": "8 free video lessons with transcripts introducing ISO 20022, SWIFT, clearing, settlement and investigations."',
 '"description": "8 free video lessons with transcripts introducing ISO 20022, SWIFT, clearing, settlement and investigations. The first 4 are open without sign-in; the remaining 4 open after free sign-in."')
# schema hasPart with per-lesson accessibility (replace if present)
parts = []
for i, lid in enumerate(OPEN + GATED):
    title, dur = TITLES[lid]
    parts.append({"@type": "LearningResource", "position": i + 1, "name": title,
                  "url": "https://www.paymentstraininghub.com/free-lessons#flLessons",
                  "isAccessibleForFree": i < 4, "timeRequired": dur,
                  "encodingFormat": "video/mp4",
                  "contentUrl": f"https://www.paymentstraininghub.com/free-videos/{lid}.mp4"})
schema = ('<script type="application/ld+json" data-pth-free-lessons-schema>'
          + json.dumps({"@context": "https://schema.org", "@type": "ItemList",
                        "name": "8 free payments video lessons",
                        "description": "First 4 open without sign-in; remaining 4 after free sign-in.",
                        "numberOfItems": 8, "itemListElement": parts}) + "</script>")
if "data-pth-free-lessons-schema" in s:
    s = re.sub(r'<script type="application/ld\+json" data-pth-free-lessons-schema>.*?</script>', schema, s, flags=re.S)
else:
    s = s.replace("</head>", schema + "</head>", 1)

s = s.replace('<a class="pf-btn-primary" id="flHeroCta" href="signin?next=/free-lessons">Sign in free and start watching</a>',
              '<a class="pf-btn-primary" id="flHeroCta" href="#flFirstLesson">Watch the first 4 free, no sign-in</a>')
s = s.replace('<p id="flLessonsSub">Included with your free account. No card required.</p>',
              '<p id="flLessonsSub">Lessons 1 to 4 are open without sign-in. Lessons 5 to 8 open after free sign-in. No card required.</p>')

# cards: open first 4 (real src, no lock), label gated 5-8
# dedupe any repeated attrs from earlier runs, then apply once
s = re.sub(r'(src="free-videos/[a-z0-9-]+\.mp4\?v=20261215fast" )(?:src="free-videos/[a-z0-9-]+\.mp4\?v=20261215fast" )+', r'\1', s)
s = re.sub(r'(data-fl-open="[01]")(?: data-fl-open="[01]")+', r'\1', s)
for lid in OPEN:
    if f'free-videos/{lid}.mp4' in s and f'data-fl-src="free-videos/{lid}.mp4?v=20261215fast" data-fl-open' not in s:
        s = s.replace(f'data-fl-src="free-videos/{lid}.mp4?v=20261215fast"',
                      f'src="free-videos/{lid}.mp4?v=20261215fast" data-fl-src="free-videos/{lid}.mp4?v=20261215fast" data-fl-open="1"')
for lid in GATED:
    if f'data-fl-src="free-videos/{lid}.mp4?v=20261215fast" data-fl-open' not in s:
        s = s.replace(f'data-fl-src="free-videos/{lid}.mp4?v=20261215fast"',
                      f'data-fl-src="free-videos/{lid}.mp4?v=20261215fast" data-fl-open="0"')
# remove lock overlays only inside open cards: lock div follows open video tag
s = re.sub(r'(data-fl-open="1"[^>]*></video>)<div class="fl-lock">.*?</div>', r"\1", s)
s = s.replace('<p class="fl-meta">Free video lesson · 3:36</p>', '<p class="fl-meta">Open free lesson, no sign-in · 3:36</p>')
s = s.replace('<p class="fl-meta">Free video lesson · 4:33</p>', '<p class="fl-meta">Open free lesson, no sign-in · 4:33</p>')
s = s.replace('<p class="fl-meta">Free video lesson · 3:48</p>', '<p class="fl-meta">Open free lesson, no sign-in · 3:48</p>')
# investigation and payment-apis share 4:05; handle by title proximity
s = s.replace('<p class="fl-meta">Free video lesson · 4:05</p><h3>Beneficiary says',
              '<p class="fl-meta">Open free lesson, no sign-in · 4:05</p><h3>Beneficiary says')
for dur in ["4:05", "4:08", "3:37", "4:16"]:
    s = s.replace(f'<p class="fl-meta">Free video lesson · {dur}</p>',
                  f'<p class="fl-meta">Free lesson after free sign-in · {dur}</p>')

# inline unlock script: open lessons always playable; gated only signed-in
s = s.replace(
 "    vids.forEach(function(v){if(!v.getAttribute('src'))v.src=v.getAttribute('data-fl-src');v.setAttribute('controls','');v.parentNode.classList.remove('locked');});",
 "    vids.forEach(function(v){if(!v.getAttribute('src'))v.src=v.getAttribute('data-fl-src');v.setAttribute('controls','');v.parentNode.classList.remove('locked');var lk=v.parentNode.querySelector('.fl-lock');if(lk)lk.style.display='none';});")
s = s.replace(
 "    var sub=document.getElementById('flLessonsSub');if(sub)sub.textContent='Included free with your account. No card required.';",
 "    var sub=document.getElementById('flLessonsSub');if(sub)sub.textContent='All 8 free lessons are open with your account. No card required.';")
s = s.replace(
 "  if(!apply()){vids.forEach(function(v){v.removeAttribute('controls');v.parentNode.classList.add('locked');});",
 "  if(!apply()){vids.forEach(function(v){if(v.getAttribute('data-fl-open')==='1'){if(!v.getAttribute('src'))v.src=v.getAttribute('data-fl-src');v.setAttribute('controls','');v.parentNode.classList.remove('locked');}else{v.removeAttribute('controls');v.parentNode.classList.add('locked');}});")
save(p, s, orig)
print("changed", len(changed))
for c in sorted(set(changed)): print(c)
