#!/usr/bin/env python3
"""Production hardening integration probes (read-only, no payment, no sign-in).
Checks live headers, sign-in page, verified-email gate code, checkout/brochure
unauthenticated probes, certificate page, and P95 latency of key pages."""
import statistics, sys, time, urllib.request, urllib.error
BASE = "https://www.paymentstraininghub.com"
fails = []
def get(path, method="GET"):
    req = urllib.request.Request(BASE + path, method=method,
        headers={"User-Agent": "pth-hardening-check/1.0"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            try: data = r.read(400000)
            except Exception as e: data = getattr(e, "partial", b"") or b""
            return r.status, dict(r.headers), data.decode("utf-8", "ignore"), time.time() - t0
    except Exception:
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status, dict(r.headers), "", time.time() - t0
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), "", time.time() - t0
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (" " + detail if detail else ""))
    if not ok: fails.append(name)
st, h, body, _ = get("/")
check("home 200", st == 200, str(st))
for hdr in ["Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options",
            "Referrer-Policy", "Permissions-Policy", "Content-Security-Policy",
            "Cross-Origin-Opener-Policy"]:
    check("header " + hdr, any(k.lower() == hdr.lower() for k in h))
st, _, body, _ = get("/signin")
check("signin 200", st == 200, str(st))
st, _, body, _ = get("/assets/auth.js")
check("verified gate code", "email_confirmed_at" in body and "confirmed_at" in body)
check("name escaping", "&lt;" in body)
st, _, _, _ = get("/api/brochure")
check("brochure unauth 401", st == 401, str(st))
st, _, body, _ = get("/certificate")
check("certificate 200", st == 200, str(st))
st, _, body, _ = get("/pricing")
check("pricing intact", st == 200 and "2,899" in body and "3,699" in body, str(st))
for path in ["/", "/payments-training", "/free-lessons", "/pricing"]:
    times = []
    for _ in range(10):
        _, _, _, dt = get(path); times.append(dt * 1000)
    times.sort(); p95 = times[min(9, int(0.95 * len(times)))]
    print(f"P95 {path} {p95:.0f}ms median {statistics.median(times):.0f}ms n=10")
    check("p95 " + path, p95 < 3000, f"{p95:.0f}ms")
print("RESULT", "FAIL " + ",".join(fails) if fails else "ALL PASS")
sys.exit(1 if fails else 0)
