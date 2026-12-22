#!/usr/bin/env python3
"""GSC fixes: Santa v3 top banner, MT202/FAQ internal links, sitemap prune. Idempotent."""
import re, os

# --- Homepage: move Christmas banner to very top of <main>, Santa v3 ---
s = open("index.html").read()
m = re.search(r'<style>@keyframes pthSantaGlow.*?</section>', s, re.S)
assert m, "banner not found"
banner = m.group(0).replace("santa-christmas-v2.gif", "santa-christmas-v3.gif?v=20261223santa3")
banner = banner.replace("margin:22px auto", "margin:14px auto 18px")
s = s.replace(m.group(0), "", 1)
if "pth-christmas-offer" not in s.split("<main>", 1)[1][:4000]:
    s = s.replace("<main>", "<main>\n" + banner + "\n", 1)
# MT202 + FAQ internal links (homepage, crawlable)
links = ('<nav aria-label="Popular guides" style="max-width:1080px;margin:0 auto 18px;padding:0 16px;'
         'display:flex;gap:10px;flex-wrap:wrap;justify-content:center">'
         '<a href="guides/mt202-explained">MT202 Explained</a>'
         '<a href="guides/mt202-cov-explained">MT202 COV Explained</a>'
         '<a href="lessons/ch64s1">MT202 Lesson</a>'
         '<a href="faq">Payments Training FAQ</a></nav>')
if "Popular guides" not in s:
    s = s.replace(banner, banner + "\n" + links, 1)
open("index.html", "w").write(s)

# --- Pricing: Santa v3 ---
p = open("pricing.html").read()
p = p.replace("santa-christmas-v2.gif", "santa-christmas-v3.gif?v=20261223santa3")
p = p.replace("santa-christmas.gif", "santa-christmas-v3.gif?v=20261223santa3")
open("pricing.html", "w").write(p)

# --- Sitemap: prune thin tests + noindex pages, bump home lastmod ---
sm = open("sitemap.xml").read()
entries = re.findall(r"<url>.*?</url>", sm, re.S)
kept, removed = [], []
for e in entries:
    loc = re.search(r"<loc>(.*?)</loc>", e).group(1)
    path = loc.replace("https://www.paymentstraininghub.com", "").strip("/")
    drop = path.startswith("tests/")
    if not drop and path:
        f = path + ".html"
        if os.path.exists(f) and 'name="robots" content="noindex' in open(f, errors="ignore").read(4000):
            drop = True
    (removed if drop else kept).append(e)
out = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
for e in kept:
    if "<loc>https://www.paymentstraininghub.com/</loc>" in e:
        e = re.sub(r"<lastmod>.*?</lastmod>", "<lastmod>2026-12-23</lastmod>", e)
    out += e.strip() + "\n"
out += "</urlset>\n"
open("sitemap.xml", "w").write(out)
print(f"sitemap kept={len(kept)} removed={len(removed)}")
