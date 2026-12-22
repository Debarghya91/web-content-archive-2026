#!/usr/bin/env python3
"""Remove pricing cha-ching audio and replay-price-drop button sitewide.

Idempotent: a second run changes no files.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSION = "20261223nochaching1"


def update(path, transform):
    text = path.read_text()
    new = transform(text)
    if new != text:
        path.write_text(new)
        return 1
    return 0


def fix_js(text):
    # Delete embedded audio, unlock/queue logic and coin() entirely.
    text = re.sub(
        r"var chaChing=new Audio\(.*?\n(?=function fmt\()",
        "",
        text,
        flags=re.S,
    )
    replacements = {
        "function finish(r,sound){": "function finish(r){",
        "r.sv.classList.add('pf-show');r.card.dataset.pfDone='1';if(sound)coin();":
            "r.sv.classList.add('pf-show');r.card.dataset.pfDone='1';",
        "function animateCard(card,forceSound){": "function animateCard(card){",
        "finish(r,forceSound);return;": "finish(r);return;",
        "else{finish(r,true);}": "else{finish(r);}",
        "function animateAll(forceSound){generation++;cards().forEach(function(c,i){\n setTimeout(function(){animateCard(c,forceSound);},i*180);});}":
            "function animateAll(){generation++;cards().forEach(function(c,i){\n setTimeout(function(){animateCard(c);},i*180);});}",
        "function animateHome(card,delay,forceSound){": "function animateHome(card,delay){",
        "function done(sound){": "function done(){",
        "cross.classList.add('pf-struck');if(save)save.classList.add('pf-show');if(sound)coin();}":
            "cross.classList.add('pf-struck');if(save)save.classList.add('pf-show');}",
        "if(reduce){done(forceSound);return;}": "if(reduce){done();return;}",
        "else done(true);}": "else done();}",
        "countdown finished off-screen before the price was scrolled into view.\n   Fix: observe the price element itself, run 2s, replay on re-entry. */":
            "countdown finished off-screen before the price was scrolled into view.\n   Fix: observe the price element itself and run for 2s on entry. */",
        "   arm on entry, disarm on exit, stagger cards. 1.4s countdown kept. */":
            "   arm on entry, disarm on exit, stagger cards. 1.4s countdown kept. */",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    # Delete replay-button wiggle helper and both button handlers.
    text = re.sub(
        r"function wiggle\(btn\)\{.*?\n(?=function cards\(\))",
        "",
        text,
        flags=re.S,
    )
    text = re.sub(
        r" var btn=document\.querySelector\('\.pth-replay-home'\);\n"
        r" if\(btn\)btn\.addEventListener\('click',function\(\)\{\n"
        r".*?\}\);\n",
        "",
        text,
        flags=re.S,
    )
    text = re.sub(
        r" var replay=sec\.querySelector\('\.pf-pr-replay'\);\n"
        r" if\(replay\)replay\.addEventListener\('click',function\(\)\{\n"
        r".*?\}\);\n",
        "",
        text,
        flags=re.S,
    )
    text = text.replace("/* Replay on scroll re-entry, same as homepage: observe the price itself,",
                        "/* Animate on scroll entry, same as homepage: observe the price itself,")
    return text


def fix_css(text):
    lines = []
    for line in text.splitlines(True):
        if any(token in line for token in (
            "Funny replay price-drop button",
            ".pf-pr-replay",
            ".pth-replay-home",
            "pf-replay-wiggle",
            "pf-coin-spin",
        )):
            continue
        lines.append(line)
    return "".join(lines)


def fix_pricing(text):
    text = re.sub(
        r'<button type="button" class="pf-pr-replay[^>]*>.*?</button>',
        "",
        text,
        flags=re.S,
    )
    text = re.sub(
        r'(pricing-reel\.(?:css|js)\?v=)[^"\']+',
        r'\g<1>' + VERSION,
        text,
    )
    return text


def fix_guard(text):
    text = text.replace(
        '                    "Replay the price", "pricing-reel.css", "pricing-reel.js",\n',
        '                    "pricing-reel.css", "pricing-reel.js",\n',
    )
    marker = '''    # Nav placement lock (owner rule 23 Dec 2026): side panel order\n'''
    block = '''    # No cha-ching audio or replay-price-drop button (owner rule
    # 23 Dec 2026): neither the sound trigger nor the button may return.
    _pricing_js = open(os.path.join(ROOT, "assets/pricing-reel.js"),
                       errors="ignore").read()
    _pricing_css = open(os.path.join(ROOT, "assets/pricing-reel.css"),
                        errors="ignore").read()
    for _bad in ("chaChing", "cha-ching", "unlockAudio", "coin()",
                 "pf-pr-replay", "pth-replay-home",
                 "Again! Replay the price drop"):
        if _bad in pricing or _bad in _pricing_js or _bad in _pricing_css:
            fails.append(f"pricing: removed sound/replay returned: {_bad}")
'''
    if "removed sound/replay returned" not in text:
        text = text.replace(marker, block + marker)
    return text


def main():
    changed = 0
    changed += update(ROOT / "assets/pricing-reel.js", fix_js)
    changed += update(ROOT / "assets/pricing-reel.css", fix_css)
    changed += update(ROOT / "pricing.html", fix_pricing)
    changed += update(ROOT / "scripts/check_player_table_guard.py", fix_guard)
    print(f"changed_files={changed}")


if __name__ == "__main__":
    main()
